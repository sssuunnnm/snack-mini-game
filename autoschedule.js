// ============================
//  AUTO GAME SCHEDULER (경마 / 복권)
// ============================
//  - 관리자가 설정한 운영 시간대 안에서, 설정한 주기마다 라운드를 자동으로
//    오픈/마감합니다. 여러 클라이언트가 동시에 tick을 돌더라도 runTransaction
//    덕분에 단 한 명의 commit만 적용됩니다 (기존 룰렛/경마/복권 라운드
//    전환 디자인과 동일).
//  - 결과 애니메이션(racing/drawn)은 기존 사용자 측 로직이 처리합니다.

const AUTO_SCHED_TICK_MS = 15000;        // 15초마다 체크
const AUTO_SCHED_GRACE_MS = 10000;       // 결과 노출 유예 (다음 라운드 자동 오픈 전)
const HOLDJAK_NEXT_DELAY_MS = 8000;      // 홀짝 결과 공개 후 다음 라운드까지 대기
const SCHED_DEFAULT = {
  enabled: false,
  startHour: 18,
  startMin: 0,
  endHour: 22,
  endMin: 0,
  intervalMin: 30,
};

let _autoSchedTimer = null;

// 현재 시각이 운영 시간대에 포함되는지 (end < start면 자정 넘김으로 처리)
function isWithinSchedule(s, now) {
  if (!s || !s.enabled) return false;
  const d = now || new Date();
  const cur = d.getHours() * 60 + d.getMinutes();
  const start = ((s.startHour | 0) * 60 + (s.startMin | 0)) % 1440;
  const end = ((s.endHour | 0) * 60 + (s.endMin | 0)) % 1440;
  if (start === end) return true; // 24시간 운영
  if (start < end) return cur >= start && cur < end;
  return cur >= start || cur < end; // 자정을 넘는 구간
}

// 운영 시간대 요약 텍스트 (UI용)
function formatScheduleWindow(s) {
  if (!s) return "";
  const pad = (n) => String(n | 0).padStart(2, "0");
  return `${pad(s.startHour)}:${pad(s.startMin)} ~ ${pad(s.endHour)}:${pad(s.endMin)}`;
}

// ─── 전역 운영시간 ───
//  모든 자동 운영 게임이 공유하는 단일 운영 시간대. 게임별 schedule.enabled는
//  "이 게임이 운영시간 안에서 자동으로 돌지" 여부만 결정하고, 시간 윈도우 자체는
//  여기서 한 번에 관리한다.
function getOperatingHours() {
  return store.settings?.operatingHours || null;
}

// 전역 자동 운영 마스터 스위치가 켜져 있는지
function isOperatingEnabled() {
  return !!getOperatingHours()?.enabled;
}

// 지금이 전역 운영 시간대 안인지 (마스터 OFF면 항상 false)
function isOperatingNow(now) {
  const o = getOperatingHours();
  if (!o || !o.enabled) return false;
  return isWithinSchedule(o, now);
}

// 다음 hour:min(정각 0초) 시각의 ms. now보다 같거나 이전이면 다음 날로.
function nextTimeAtMs(now, hour, min) {
  const d = new Date(now);
  d.setHours(hour | 0, min | 0, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

// 리더보드용 운영 상태 요약.
//  { enabled, open, full, ms } — full=24시간 운영이면 ms 없음.
//  open=true면 ms는 "운영 종료까지", open=false면 "다음 운영까지".
function getOperatingStatus(now = Date.now()) {
  const o = getOperatingHours();
  if (!o || !o.enabled) return { enabled: false };
  const startMin = ((o.startHour | 0) * 60 + (o.startMin | 0)) % 1440;
  const endMin = ((o.endHour | 0) * 60 + (o.endMin | 0)) % 1440;
  if (startMin === endMin) return { enabled: true, open: true, full: true };
  const open = isWithinSchedule(o, new Date(now));
  const target = open
    ? nextTimeAtMs(now, o.endHour, o.endMin)
    : nextTimeAtMs(now, o.startHour, o.startMin);
  return { enabled: true, open, full: false, ms: Math.max(0, target - now) };
}

// ms → "HH:MM:SS" (항상 24시간 미만이라 가정)
function formatHMS(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

// 현재 시각이 속한 베팅 운영 윈도우의 "시작 시각(ms)"을 반환. 윈도우 밖이거나 자동운영 OFF면 null.
//  베팅은 전역 운영시간을 윈도우로 사용하되, 베팅 참여 토글이 켜져 있을 때만 동작한다.
function getCurrentBettingWindowStart(now = new Date()) {
  if (!store.settings?.bettingSchedule?.enabled) return null;
  const s = getOperatingHours();
  if (!s?.enabled) return null;
  if (!isWithinSchedule(s, now)) return null;
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = (s.startHour | 0) * 60 + (s.startMin | 0);
  const end = (s.endHour | 0) * 60 + (s.endMin | 0);
  const d = new Date(now);
  d.setSeconds(0, 0);
  d.setHours(s.startHour | 0, s.startMin | 0);
  if (start <= end) return d.getTime();
  // 자정 넘김 윈도우: cur >= start면 오늘 start, cur < end면 어제 start
  if (cur >= start) return d.getTime();
  d.setDate(d.getDate() - 1);
  return d.getTime();
}

function startAutoScheduler() {
  if (_autoSchedTimer) return;
  if (window._saveOverride) return; // 로컬 모드에서는 자동운영 비활성
  _autoSchedTimer = setInterval(autoSchedulerTick, AUTO_SCHED_TICK_MS);
  setTimeout(autoSchedulerTick, 2000); // 첫 실행
}

async function autoSchedulerTick() {
  if (window._saveOverride) return;
  if (!window._auth?.currentUser) return;

  try { await tickHorseraceSchedule(); }
  catch (e) { console.warn("[scheduler] horserace:", e?.message); }

  try { await tickLotterySchedule(); }
  catch (e) { console.warn("[scheduler] lottery:", e?.message); }

  try { await tickHoldjakSchedule(); }
  catch (e) { console.warn("[scheduler] holdjak:", e?.message); }

  // 베팅 오픈 상태와 운영시간 배너는 별도 DB 쓰기 없이 클라이언트에서 도출되므로
  // 메인 페이지가 활성이면 윈도우 경계가 지나는 순간 배너/베팅 패널 갱신
  if (isOperatingEnabled()) {
    const active = document.querySelector(".page.active");
    if (active?.id === "page-main" && typeof renderMain === "function") {
      renderMain();
    }
  }
}

// ─── 경마 ───
async function tickHorseraceSchedule() {
  const h = store.horserace;
  if (!h) return;
  const status = h.status || "idle";

  // racing이 너무 오래 멈춰 있으면 페이지 미방문 상태이므로 스케줄러가 정산.
  // (기존 사용자 트리거 흐름: handleHorseRacing → tryResolveHorserace)
  if (status === "racing") {
    const ms = typeof HORSERACE_RACE_MS !== "undefined" ? HORSERACE_RACE_MS : 5500;
    if (h.closedAt && Date.now() - h.closedAt >= ms + 1000) {
      if (typeof tryResolveHorserace === "function") {
        await tryResolveHorserace(h.round);
      }
    }
    return;
  }

  const s = h.schedule;
  if (!s?.enabled) return;
  if (!isOperatingNow()) return;

  const intervalMs = (s.intervalMin | 0) * 60000;
  if (intervalMs <= 0) return;

  const now = Date.now();

  if (status === "open") {
    if (h.openedAt && now - h.openedAt >= intervalMs) {
      await autoCloseHorserace(h.round);
    }
  } else if (status === "idle" || status === "done") {
    const since = h.resolvedAt || 0;
    if (now - since >= AUTO_SCHED_GRACE_MS) {
      await autoOpenHorserace();
    }
  }
}

async function autoOpenHorserace() {
  const defaults = typeof DEFAULT_HORSES !== "undefined" ? DEFAULT_HORSES : [];
  const tx = await window._runTransaction(dbRef("store/horserace"), (data) => {
    if (!data) return;
    if (data.status === "open" || data.status === "racing") return;
    if (!data.schedule?.enabled) return;
    if (!isOperatingNow()) return;
    if (Date.now() - (data.resolvedAt || 0) < AUTO_SCHED_GRACE_MS) return;

    const prevHorses = Array.isArray(data.horses)
      ? data.horses
      : Object.values(data.horses || {});
    const horses = prevHorses.length ? prevHorses : defaults.map((x) => ({ ...x }));
    if (!horses.length) return;

    data.round = (data.round || 0) + 1;
    data.status = "open";
    data.horses = horses;
    data.winner = null;
    data.closedAt = null;
    data.resolvedAt = null;
    data.openedAt = Date.now();
    return data;
  });
  if (tx?.committed) {
    console.log("[scheduler] horserace auto-open round", tx.snapshot.val()?.round);
  }
}

async function autoCloseHorserace(round) {
  const tx = await window._runTransaction(dbRef("store/horserace"), (data) => {
    if (!data) return;
    if (data.round !== round) return;
    if (data.status !== "open") return;
    if (!data.openedAt) return;
    const s = data.schedule;
    if (!s) return;
    if (Date.now() - data.openedAt < (s.intervalMin | 0) * 60000) return;

    const horses = Array.isArray(data.horses)
      ? data.horses
      : Object.values(data.horses || {});
    if (!horses.length) return;

    // 가중치(1/odds)로 우승마 자동 선택 — 기존 adminHorseraceStartRace와 동일
    const weights = horses.map((x) => 1 / Math.max(0.1, parseFloat(x.odds) || 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let winner = horses[0].id;
    for (let i = 0; i < horses.length; i++) {
      r -= weights[i];
      if (r <= 0) { winner = horses[i].id; break; }
    }

    data.status = "racing";
    data.winner = winner;
    data.closedAt = Date.now();
    return data;
  });
  if (tx?.committed) {
    console.log("[scheduler] horserace auto-close round", round);
  }
}

// ─── 복권 ───
async function tickLotterySchedule() {
  const l = store.lottery;
  if (!l) return;
  const status = l.status || "idle";

  // drawn이 너무 오래 멈춰 있으면 페이지 미방문 상태이므로 스케줄러가 정산.
  // (기존 사용자 트리거 흐름: handleLotteryDrawing → tryResolveLottery)
  if (status === "drawn") {
    const ms = typeof LOTTERY_DRAW_MS !== "undefined" ? LOTTERY_DRAW_MS : 6500;
    if (l.drawnAt && Date.now() - l.drawnAt >= ms + 1000) {
      if (typeof tryResolveLottery === "function") {
        await tryResolveLottery(l.round);
      }
    }
    return;
  }

  const s = l.schedule;
  if (!s?.enabled) return;
  if (!isOperatingNow()) return;

  const intervalMs = (s.intervalMin | 0) * 60000;
  if (intervalMs <= 0) return;

  const now = Date.now();

  if (status === "open") {
    if (l.openedAt && now - l.openedAt >= intervalMs) {
      await autoDrawLottery(l.round);
    }
  } else if (status === "idle" || status === "done") {
    const since = l.resolvedAt || 0;
    if (now - since >= AUTO_SCHED_GRACE_MS) {
      await autoOpenLottery();
    }
  }
}

async function autoOpenLottery() {
  const tx = await window._runTransaction(dbRef("store/lottery"), (data) => {
    if (!data) return;
    if (data.status === "open" || data.status === "drawn") return;
    if (!data.schedule?.enabled) return;
    if (!isOperatingNow()) return;
    if (Date.now() - (data.resolvedAt || 0) < AUTO_SCHED_GRACE_MS) return;

    data.round = (data.round || 0) + 1;
    data.status = "open";
    data.numbers = [];
    data.closedAt = null;
    data.drawnAt = null;
    data.resolvedAt = null;
    data.openedAt = Date.now();
    if (!data.payouts) data.payouts = { 6: 500, 5: 50, 4: 10, 3: 3 };
    if (!data.ticketPrice) data.ticketPrice = 5;
    return data;
  });
  if (tx?.committed) {
    console.log("[scheduler] lottery auto-open round", tx.snapshot.val()?.round);
  }
}

async function autoDrawLottery(round) {
  const numMax = typeof LOTTERY_NUMBER_MAX !== "undefined" ? LOTTERY_NUMBER_MAX : 45;
  const pickCount = typeof LOTTERY_PICK_COUNT !== "undefined" ? LOTTERY_PICK_COUNT : 6;
  const pool = Array.from({ length: numMax }, (_, i) => i + 1);
  const numbers = [];
  while (numbers.length < pickCount && pool.length) {
    const idx = Math.floor(Math.random() * pool.length);
    numbers.push(pool.splice(idx, 1)[0]);
  }
  numbers.sort((a, b) => a - b);

  const tx = await window._runTransaction(dbRef("store/lottery"), (data) => {
    if (!data) return;
    if (data.round !== round) return;
    if (data.status !== "open") return;
    if (!data.openedAt) return;
    const s = data.schedule;
    if (!s) return;
    if (Date.now() - data.openedAt < (s.intervalMin | 0) * 60000) return;

    data.status = "drawn";
    data.numbers = numbers;
    data.drawnAt = Date.now();
    data.closedAt = Date.now();
    return data;
  });
  if (tx?.committed) {
    console.log("[scheduler] lottery auto-draw round", round);
  }
}

// ─── 홀짝: 라운드 단위 자동 운영 ───
//  자동 운영이 켜져 있으면 운영 시간대 안에서 라운드가 스스로
//  오픈 → (HJ_DURATION 경과) 결과 자동 공개 → 다음 라운드 전환을 반복합니다.
//  결과는 oddProb 기반 랜덤으로 결정되며, 페이지 미방문 상태여도
//  스케줄러가 결과를 정산하므로 라운드가 멈추지 않습니다.
function holdjakRoundMs() {
  return (typeof HJ_DURATION !== "undefined" ? HJ_DURATION : 50) * 1000;
}

async function tickHoldjakSchedule() {
  const hj = store.holdjak;
  if (!hj) return;
  const s = hj.schedule;
  const autoOn = !!(s && s.enabled);

  // (A) 결과 공개 후 다음 라운드 자동 전환 (수동/자동 모드 공통)
  if (hj.result) {
    if (!hj.resolvedAt) return;      // 레거시 데이터(타임스탬프 없음) → 건너뜀
    if (Date.now() - hj.resolvedAt < HOLDJAK_NEXT_DELAY_MS) return;
    await advanceHoldjakRound(autoOn);
    return;
  }

  if (!autoOn) return;               // 자동 운영 OFF → 관리자 수동 흐름

  // (B) 베팅 진행 중 → 라운드 시간 만료 시 자동 결과 공개.
  //     운영 시간대가 라운드 도중 끝나더라도 멈추지 않도록 윈도우와 무관하게 정산한다.
  if (hj.open) {
    if (!hj.openedAt) return;
    if (Date.now() - hj.openedAt < holdjakRoundMs()) return;
    const oddProb = Math.max(0, Math.min(100, parseInt(hj.oddProb ?? 50)));
    const result =
      hj.pendingResult || (Math.random() * 100 < oddProb ? "odd" : "even");
    if (typeof hjSetResult === "function") await hjSetResult(result);
    return;
  }

  // (C) 닫혀 있고 결과 없음 → 운영 시간대 안에서만 새 라운드 자동 오픈
  if (!isOperatingNow()) return;
  await autoOpenHoldjak();
}

async function advanceHoldjakRound(autoOn) {
  const reopen = autoOn && isOperatingNow();
  const tx = await window._runTransaction(dbRef("store/holdjak"), (data) => {
    if (!data) return;
    if (!data.result) return;        // 이미 다른 클라가 전환함
    if (!data.resolvedAt) return;
    if (Date.now() - data.resolvedAt < HOLDJAK_NEXT_DELAY_MS) return;

    // 수동 랜덤 모드는 기존처럼 즉시 재오픈을 유지한다.
    const isRandom = (data.mode || "admin") === "random";

    data.round = (data.round || 1) + 1;
    data.result = null;
    data.resolvedAt = null;
    data.pendingResult = null;

    if (reopen || isRandom) {
      data.open = true;
      data.openedAt = Date.now();
    } else {
      data.open = false;
      data.openedAt = null;
    }
    return data;
  });
  if (tx?.committed) {
    console.log(
      "[scheduler] holdjak advance to round",
      tx.snapshot.val()?.round,
    );
  }
}

async function autoOpenHoldjak() {
  const tx = await window._runTransaction(dbRef("store/holdjak"), (data) => {
    if (!data) return;
    if (data.open || data.result) return;
    if (!data.schedule?.enabled) return;
    if (!isOperatingNow()) return;

    data.open = true;
    data.result = null;
    data.pendingResult = null;
    data.openedAt = Date.now();
    return data;
  });
  if (tx?.committed) {
    console.log("[scheduler] holdjak auto-open round", tx.snapshot.val()?.round);
  }
}

// ─── 관리자 UI 공통: 스케줄 편집 카드 렌더링 ───
//   mode "interval" — 시간대 + 주기 (경마/복권)
//   mode "window"   — 시간대만 (베팅 오픈/마감)
function renderScheduleEditor(gameKey, currentSchedule, mode = "interval") {
  const s = { ...SCHED_DEFAULT, ...(currentSchedule || {}) };
  const o = getOperatingHours();
  const opOn = !!o?.enabled;
  const inWindow = isOperatingNow();
  // 게임별 상태: 운영 마스터 OFF면 안내, 참여 OFF면 OFF, 그 외 운영시간 내/외
  const statusDot = !opOn
    ? `<span style="color:var(--text-muted)">○ 전역 운영시간 OFF — 아래 설정에서 켜세요</span>`
    : !s.enabled
      ? `<span style="color:var(--text-muted)">○ 자동 운영 미참여</span>`
      : inWindow
        ? `<span style="color:var(--accent3);font-weight:800">● 운영 시간 (자동 진행 중)</span>`
        : `<span style="color:var(--text-muted)">● 참여 ON · 운영 시간 외</span>`;

  const intervalRow = mode === "interval"
    ? `
      <div class="auto-sched-grid" style="margin-top:0.5rem">
        <label class="auto-sched-lbl">주기</label>
        <div class="auto-sched-time">
          <input type="number" id="sched-${gameKey}-interval" min="1" max="1440" value="${s.intervalMin | 0}">
          <span style="font-size:0.78rem;color:var(--text-muted)">분</span>
        </div>
      </div>`
    : "";

  const helpText = mode === "interval"
    ? `전역 운영 시간대 안에서 주기마다 라운드가 자동 오픈·마감됩니다.<br>
       운영 시간은 <b>관리자 → 전역 운영 시간</b>에서 한 번에 관리합니다.`
    : `전역 운영 시간대 안에서만 베팅이 오픈됩니다.<br>
       운영 시간은 <b>관리자 → 전역 운영 시간</b>에서 한 번에 관리합니다.`;

  return `
    <div class="auto-sched-card">
      <div class="auto-sched-row">
        <div style="font-weight:800;font-size:0.85rem">⏱️ 자동 운영 참여</div>
        <label class="toggle">
          <input type="checkbox" id="sched-${gameKey}-enabled" ${s.enabled ? "checked" : ""}>
          <span class="toggle-slider"></span>
        </label>
      </div>
      <div style="font-size:0.72rem;margin:0.2rem 0 0.4rem">${statusDot}</div>
      ${intervalRow}
      <button class="btn btn-primary btn-sm" style="margin-top:0.5rem;width:100%"
        onclick="saveGameSchedule('${gameKey}')">💾 저장</button>
      <div style="font-size:0.68rem;color:var(--text-muted);margin-top:0.4rem;line-height:1.5">
        ${helpText}
      </div>
    </div>`;
}

// ─── 전역 운영 시간 편집 카드 (관리자) ───
function renderOperatingHoursEditor() {
  const o = { ...SCHED_DEFAULT, ...(getOperatingHours() || {}) };
  const pad = (n) => String(n | 0).padStart(2, "0");
  const st = getOperatingStatus();
  const statusDot = !o.enabled
    ? `<span style="color:var(--text-muted)">○ 전역 자동 운영 OFF</span>`
    : st.full
      ? `<span style="color:var(--accent3);font-weight:800">● 24시간 운영</span>`
      : st.open
        ? `<span style="color:var(--accent3);font-weight:800">● 운영 중 · 종료까지 ${formatHMS(st.ms)}</span>`
        : `<span style="color:var(--text-muted)">● 운영 대기 · 다음 운영까지 ${formatHMS(st.ms)}</span>`;

  return `
    <div class="auto-sched-card">
      <div class="auto-sched-row">
        <div style="font-weight:800;font-size:0.85rem">🕒 전역 자동 운영</div>
        <label class="toggle">
          <input type="checkbox" id="op-enabled" ${o.enabled ? "checked" : ""}>
          <span class="toggle-slider"></span>
        </label>
      </div>
      <div style="font-size:0.72rem;margin:0.2rem 0 0.6rem">${statusDot}</div>

      <div class="auto-sched-grid">
        <label class="auto-sched-lbl">시작</label>
        <div class="auto-sched-time">
          <input type="number" id="op-startH" min="0" max="23" value="${pad(o.startHour)}">
          <span>:</span>
          <input type="number" id="op-startM" min="0" max="59" value="${pad(o.startMin)}">
        </div>
        <label class="auto-sched-lbl">마감</label>
        <div class="auto-sched-time">
          <input type="number" id="op-endH" min="0" max="23" value="${pad(o.endHour)}">
          <span>:</span>
          <input type="number" id="op-endM" min="0" max="59" value="${pad(o.endMin)}">
        </div>
      </div>

      <button class="btn btn-primary btn-sm" style="margin-top:0.5rem;width:100%"
        onclick="saveOperatingHours()">💾 전역 운영 시간 저장</button>
      <div style="font-size:0.68rem;color:var(--text-muted);margin-top:0.4rem;line-height:1.5">
        모든 자동 운영 게임(경마·복권·홀짝·베팅)이 이 시간대를 공유합니다.<br>
        각 게임의 참여 여부·주기는 게임별 설정에서 조정합니다.<br>
        마감(끝 &lt; 시작)이면 자정을 넘기는 구간으로 처리됩니다.
      </div>
    </div>`;
}

async function saveOperatingHours() {
  const enabled = !!document.getElementById("op-enabled")?.checked;
  const startHour = clampInt(document.getElementById("op-startH")?.value, 0, 23, 18);
  const startMin = clampInt(document.getElementById("op-startM")?.value, 0, 59, 0);
  const endHour = clampInt(document.getElementById("op-endH")?.value, 0, 23, 22);
  const endMin = clampInt(document.getElementById("op-endM")?.value, 0, 59, 0);
  const operatingHours = { enabled, startHour, startMin, endHour, endMin };

  if (window._saveOverride) {
    if (!store.settings) store.settings = {};
    store.settings.operatingHours = operatingHours;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("전역 운영 시간 저장", "success");
    if (typeof renderAdmin === "function") renderAdmin();
    return;
  }

  try {
    await window._update(dbRef("store/settings/operatingHours"), operatingHours);
    toast(`전역 운영 시간 저장 · ${enabled ? "ON" : "OFF"}`, "success");
    if (typeof logAdminAction === "function") {
      await logAdminAction(
        "operating_hours",
        enabled
          ? `전역 자동 운영 ON · ${formatScheduleWindow(operatingHours)}`
          : "전역 자동 운영 OFF",
      );
    }
  } catch (e) {
    toast("저장 실패: " + (e?.message || ""), "error");
  }
}

async function saveGameSchedule(gameKey) {
  const handlers = {
    horserace: { path: "store/horserace/schedule", label: "🐎 경마", mode: "interval", logKey: "horserace_schedule" },
    lottery:   { path: "store/lottery/schedule",   label: "🎟️ 복권", mode: "interval", logKey: "lottery_schedule" },
    holdjak:   { path: "store/holdjak/schedule",   label: "🎲 홀짝", mode: "window", logKey: "holdjak_schedule" },
    betting:   { path: "store/settings/bettingSchedule", label: "🎯 베팅", mode: "window", logKey: "betting_schedule" },
  };
  const cfg = handlers[gameKey];
  if (!cfg) return;

  // 운영 시간 윈도우는 전역 설정에서 관리하므로, 여기서는 게임별
  // 참여 토글(enabled)과 라운드 주기(intervalMin)만 저장한다.
  const enabled = !!document.getElementById(`sched-${gameKey}-enabled`)?.checked;
  const patch = { enabled };
  if (cfg.mode === "interval") {
    patch.intervalMin = clampInt(
      document.getElementById(`sched-${gameKey}-interval`)?.value, 1, 1440, 30,
    );
  }

  if (window._saveOverride) {
    if (gameKey === "betting") {
      if (!store.settings) store.settings = {};
      store.settings.bettingSchedule = { ...store.settings.bettingSchedule, ...patch };
    } else {
      if (!store[gameKey]) store[gameKey] = {};
      store[gameKey].schedule = { ...store[gameKey].schedule, ...patch };
    }
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`${cfg.label} 저장`, "success");
    if (gameKey === "horserace" && typeof renderAdminHorseracePanel === "function") renderAdminHorseracePanel();
    if (gameKey === "lottery" && typeof renderAdminLotteryPanel === "function") renderAdminLotteryPanel();
    if (gameKey === "holdjak" && typeof renderAdminHJSection === "function") renderAdminHJSection();
    if (gameKey === "betting" && typeof renderAdmin === "function") renderAdmin();
    return;
  }

  try {
    await window._update(dbRef(cfg.path), patch);
    toast(`${cfg.label} 저장 · 참여 ${enabled ? "ON" : "OFF"}`, "success");
    if (typeof logAdminAction === "function") {
      const detail = enabled
        ? `${cfg.label} 자동 참여 ON${cfg.mode === "interval" ? ` · ${patch.intervalMin}분 주기` : ""}`
        : `${cfg.label} 자동 참여 OFF`;
      await logAdminAction(cfg.logKey, detail);
    }
  } catch (e) {
    toast("저장 실패: " + (e?.message || ""), "error");
  }
}

function clampInt(raw, min, max, fallback) {
  const n = parseInt(raw);
  if (isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
