// ============================
//  HORSE RACE
// ============================
const HORSERACE_RACE_MS = 5500;

const DEFAULT_HORSES = [
  { id: "h1", name: "썬더", emoji: "🐎", odds: 2 },
  { id: "h2", name: "라이트닝", emoji: "🐴", odds: 3 },
  { id: "h3", name: "스톰", emoji: "🦄", odds: 4 },
  { id: "h4", name: "블레이즈", emoji: "🐎", odds: 5 },
];

// 글로벌 상태
let horseSelectedId = null;
let horseBetAmount = 0;
let _horseRaceTimer = null;
let _horseRaceStartedFor = null;
let _horsePending = false;
let _horseLastNotifiedRound = null;
let _horseNotifyInitialized = false;

// 라운드가 'done'으로 새로 전환된 시점에 베팅한 유저에게 toast 알림
// (페이지에 안 들어와 있어도 결과를 알 수 있도록 store sync 단계에서 호출)
function notifyHorseraceResultIfNew() {
  if (!currentUser) return;
  const h = getHorserace();
  // 첫 sync는 알림 스킵 — 이전 세션의 결과로 toast 스팸되는 것 방지
  if (!_horseNotifyInitialized) {
    _horseNotifyInitialized = true;
    if (h.status === "done") _horseLastNotifiedRound = h.round;
    return;
  }
  if (h.status !== "done" || !h.winner) return;
  if (_horseLastNotifiedRound === h.round) return;
  _horseLastNotifiedRound = h.round;

  const u = store.users?.[currentUser];
  if (!u) return;
  const bet = (u.horseraceBets || {})[h.round];
  if (!bet) return; // 베팅 안 한 유저는 알림 안 보냄

  const horses = Array.isArray(h.horses) ? h.horses : Object.values(h.horses || {});
  const winnerHorse = horses.find((x) => x.id === h.winner);
  const winnerName = winnerHorse?.name || "?";
  const won = bet.horseId === h.winner;
  const wonAmount =
    bet.won != null
      ? bet.won
      : won
        ? Math.round(bet.amount * (parseFloat(winnerHorse?.odds) || 1))
        : 0;

  if (won) {
    toast(`🏆 ${winnerName} 우승! +${wonAmount}🪙 획득`, "success");
  } else {
    toast(`🐎 ${winnerName} 우승 — 베팅 ${bet.amount}🪙 미적중`, "error");
  }
}

function getHorserace() {
  const h = store.horserace || {};
  const horses = h.horses
    ? Array.isArray(h.horses)
      ? h.horses
      : Object.values(h.horses)
    : DEFAULT_HORSES.map((x) => ({ ...x }));
  return {
    round: h.round || 0,
    status: h.status || "idle",
    horses,
    winner: h.winner || null,
    closedAt: h.closedAt || null,
    resolvedAt: h.resolvedAt || null,
    openedAt: h.openedAt || null,
    history: h.history || [],
    schedule: h.schedule || null,
  };
}

function _hash01(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h / 4294967295;
}

function getHorseProgress(round, horseId, isWinner, elapsed) {
  const t = Math.min(1, elapsed / HORSERACE_RACE_MS);
  const target = isWinner ? 100 : 55 + _hash01(`${round}:${horseId}`) * 38; // 55~93
  // 베이스: 가속/감속이 섞인 전진감 (살짝 출렁이며 달림, 끝에서는 정확히 target)
  const surgePhase = _hash01(`${round}:${horseId}:s`) * Math.PI * 2;
  const surge = 1 + 0.14 * Math.sin(t * Math.PI * 3 + surgePhase) * (1 - t);
  const base = target * Math.min(1, t * surge);
  // 접전/추월 지터: 중반에 크게 출렁이고(±) 결승선에서는 0 → 최종 순위는 정확
  const phase = _hash01(`${round}:${horseId}:p`) * Math.PI * 2;
  const freq = 2.5 + _hash01(`${round}:${horseId}:f`) * 2; // 2.5~4.5 사이클
  const amplitude = 7 * Math.sin(Math.PI * t) * (1 - t * 0.5); // 0 → 중반 피크 → 0
  const jitter = amplitude * Math.sin(t * Math.PI * 2 * freq + phase);
  return Math.max(0, Math.min(100, base + jitter));
}

// ============================
//  유저 페이지 렌더
// ============================
function renderHorserace() {
  const page = document.getElementById("page-horserace");
  if (!page || !page.classList.contains("active")) return;

  const u = store.users[currentUser];
  if (!u) return;

  const h = getHorserace();
  const round = h.round;
  const status = h.status;
  const horses = h.horses;
  const myBet = (u.horseraceBets || {})[round] || null;

  const canBet = status === "open";

  // 말별 베팅 분포 집계 (모든 유저 합산)
  const betStats = {};
  let totalRoundCoins = 0;
  Object.values(store.users || {}).forEach((usr) => {
    const b = (usr.horseraceBets || {})[round];
    if (!b) return;
    if (!betStats[b.horseId]) betStats[b.horseId] = { count: 0, coins: 0 };
    betStats[b.horseId].count += 1;
    betStats[b.horseId].coins += b.amount || 0;
    totalRoundCoins += b.amount || 0;
  });

  // 말 선택 버튼들
  const horsesHtml = horses
    .map((horse) => {
      const isSel = horseSelectedId === horse.id;
      const isWinner = h.winner === horse.id;
      const isMyBet = myBet && myBet.horseId === horse.id;
      const stat = betStats[horse.id];
      const sharePct = totalRoundCoins > 0
        ? Math.round(((stat?.coins || 0) / totalRoundCoins) * 100)
        : 0;
      return `
      <button class="horse-card ${isSel ? "selected" : ""} ${isWinner && status === "done" ? "winner" : ""}"
        onclick="selectHorse('${horse.id}')"
        ${canBet ? "" : "disabled"}>
        <div class="horse-emoji">${horse.emoji || "🐎"}</div>
        <div class="horse-name">${escHtml(horse.name)}</div>
        <div class="horse-odds">×${horse.odds}</div>
        ${stat
          ? `<div class="horse-bet-dist">
              👥 ${stat.count}명 · ${stat.coins}🪙${totalRoundCoins > 0 ? ` · ${sharePct}%` : ""}
            </div>`
          : `<div class="horse-bet-dist" style="opacity:0.4">베팅 없음</div>`}
        ${isMyBet ? `<div class="horse-mybet">내 ${myBet.amount}🪙</div>` : ""}
        ${isWinner && status === "done" ? `<div class="horse-winner-tag">🏆 우승</div>` : ""}
      </button>`;
    })
    .join("");

  // 베팅 컨트롤
  const selectionLabel = horseSelectedId
    ? horses.find((x) => x.id === horseSelectedId)?.name || "선택"
    : "선택 없음";

  const betControls =
    canBet && !myBet
      ? `
    <div class="divider"></div>
    <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.4rem">
      선택: <b style="color:var(--text)">${escHtml(selectionLabel)}</b>
    </div>
    <div class="bet-controls">
      <button class="bet-btn" onclick="adjustHorseBet(-1)">−</button>
      <input type="number" class="bet-num" id="horse-bet-amount" min="0"
        inputmode="numeric" value="${horseBetAmount}"
        oninput="setHorseBetAmount(this.value)">
      <button class="bet-btn" onclick="adjustHorseBet(1)">+</button>
      <button class="btn btn-primary btn-sm" onclick="placeHorseBet()"
        style="flex:1;margin-left:0.3rem">베팅</button>
    </div>
    <div class="bet-remaining" id="horse-bet-remaining">
      잔여 코인: ${(u.coins || 0) - horseBetAmount}개
    </div>`
      : myBet && canBet
        ? `<div style="font-size:0.82rem;color:var(--accent3);text-align:center;padding:0.5rem">
            ✅ 베팅 완료: ${escHtml(horses.find((x) => x.id === myBet.horseId)?.name || "")} ${myBet.amount}🪙
          </div>`
        : "";

  // 트랙 (racing 또는 done)
  const showTrack = status === "racing" || status === "done";
  const elapsed = h.closedAt ? Math.min(HORSERACE_RACE_MS, Date.now() - h.closedAt) : 0;
  const trackHtml = showTrack
    ? `
    <div class="card">
      <div class="card-title">🏁 레이스 트랙</div>
      <div id="horse-track-area" class="${status === "racing" ? "is-racing" : ""}">
        ${horses
          .map((horse) => {
            const isWinner = h.winner === horse.id;
            const isDone = status === "done";
            const isRacing = status === "racing";
            const pct =
              isDone
                ? isWinner
                  ? 100
                  : getHorseProgress(round, horse.id, false, HORSERACE_RACE_MS)
                : getHorseProgress(round, horse.id, isWinner, elapsed);
            return `
            <div class="horse-track-row">
              <div class="horse-track-label">${escHtml(horse.name)}</div>
              <div class="horse-lane">
                <div class="horse-track-bar-bg">
                  <div class="horse-track-bar-fill ${isWinner && isDone ? "winner" : ""}"
                    data-horse="${horse.id}"
                    style="width:${pct}%"></div>
                </div>
                <div class="horse-finish-line"></div>
                <div class="horse-runner ${isRacing ? "galloping" : ""} ${isWinner && isDone ? "winner-celebrate" : ""}"
                  data-horse-runner="${horse.id}"
                  style="left:${pct}%">${horse.emoji || "🐎"}</div>
              </div>
            </div>`;
          })
          .join("")}
      </div>
      ${
        status === "done" && h.winner
          ? `<div style="text-align:center;font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--accent2);margin-top:0.6rem">
              🏆 ${escHtml(horses.find((x) => x.id === h.winner)?.name || "?")} 우승!
            </div>`
          : ""
      }
    </div>`
    : "";

  document.getElementById("horserace-content").innerHTML = `
    <div class="card" style="display:flex;align-items:center;justify-content:space-between">
      <div>
        <div style="font-size:0.8rem;color:var(--text-muted)">내 잔여 코인</div>
        <div style="font-family:'Jua',sans-serif;font-size:2rem;color:var(--coin)">🪙 ${u.coins || 0}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:0.72rem;color:var(--text-muted)">라운드</div>
        <div style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--accent2)">#${round}</div>
        <div style="font-size:0.7rem;font-weight:800;margin-top:0.2rem;color:${status === "open" ? "var(--accent3)" : "var(--text-muted)"}">
          ${status === "open" ? "● 베팅 오픈" : status === "racing" ? "🏁 레이스 중" : status === "done" ? "● 종료" : "⏸ 대기"}
        </div>
      </div>
    </div>

    ${trackHtml}

    ${
      status === "open" || status === "done"
        ? `
    <div class="card">
      <div class="card-title">🐎 출전 말 (×배당)</div>
      <div class="horse-grid">${horsesHtml}</div>
      ${betControls}
    </div>`
        : status === "idle"
          ? `<div class="card" style="text-align:center;color:var(--text-muted);font-size:0.85rem;padding:1.5rem">
              🐎 관리자가 라운드를 시작하면 베팅할 수 있어요
            </div>`
          : ""
    }

    <div class="card">
      <div class="card-title">📜 최근 결과</div>
      ${renderHorseHistory(h)}
    </div>`;

  handleHorseRacing(h);
}

function renderHorseHistory(h) {
  const hist = Array.isArray(h.history)
    ? h.history
    : Object.values(h.history || {});
  if (!hist.length)
    return '<div style="color:var(--text-muted);font-size:0.78rem;text-align:center">기록 없음</div>';
  const reversed = [...hist].reverse().slice(0, 10);
  return reversed
    .map(
      (rec) => `
    <div class="user-row" style="font-size:0.82rem">
      <div style="color:var(--text-muted);min-width:32px">R${rec.round}</div>
      <div style="flex:1;font-weight:800">${rec.emoji || "🐎"} ${escHtml(rec.name || "?")}</div>
      <div style="color:var(--coin)">×${rec.odds || "?"}</div>
    </div>`
    )
    .join("");
}

// ============================
//  유저 액션
// ============================
function selectHorse(id) {
  if (getHorserace().status !== "open") {
    toast("베팅이 닫혀있어요", "error");
    return;
  }
  const u = store.users[currentUser];
  if ((u.horseraceBets || {})[getHorserace().round]) {
    toast("이미 베팅했어요", "error");
    return;
  }
  horseSelectedId = id;
  renderHorserace();
}

function setHorseBetAmount(val) {
  const u = store.users[currentUser];
  if (!u) return;
  let n = parseInt(val);
  if (isNaN(n) || n < 0) n = 0;
  const max = u.coins || 0;
  if (n > max) {
    toast(`최대 ${max}🪙 까지 가능`, "error");
    n = max;
  }
  horseBetAmount = n;
  const inp = document.getElementById("horse-bet-amount");
  if (inp && document.activeElement !== inp) inp.value = n;
  const rem = document.getElementById("horse-bet-remaining");
  if (rem) rem.textContent = `잔여 코인: ${(u.coins || 0) - n}개`;
}

function adjustHorseBet(delta) {
  const newAmt = horseBetAmount + delta;
  if (newAmt < 0) return;
  setHorseBetAmount(newAmt);
}

async function placeHorseBet() {
  if (_horsePending) return;
  if (!horseSelectedId) {
    toast("말을 선택하세요", "error");
    return;
  }
  if (horseBetAmount <= 0) {
    toast("베팅 코인을 1 이상으로", "error");
    return;
  }

  const h = getHorserace();
  if (h.status !== "open") {
    toast("베팅 마감됨", "error");
    return;
  }

  const round = h.round;
  const horseId = horseSelectedId;
  const amount = horseBetAmount;

  _horsePending = true;
  try {
    if (window._saveOverride) {
      const u = store.users[currentUser];
      if ((u.coins || 0) < amount) {
        toast("코인 부족", "error");
        return;
      }
      if ((u.horseraceBets || {})[round]) {
        toast("이미 베팅", "error");
        return;
      }
      if (!u.horseraceBets) u.horseraceBets = {};
      u.horseraceBets[round] = { horseId, amount };
      u.coins = (u.coins || 0) - amount;
      localStorage.setItem("snackbet_store", JSON.stringify(store));
      horseBetAmount = 0;
      horseSelectedId = null;
      toast("베팅 완료!", "success");
      renderHorserace();
      return;
    }

    const tx = await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (data) => {
        if (!data) return;
        if ((data.coins || 0) < amount) return;
        if ((data.horseraceBets || {})[round]) return;
        if (!data.horseraceBets) data.horseraceBets = {};
        data.horseraceBets[round] = { horseId, amount };
        data.coins = (data.coins || 0) - amount;
        return data;
      }
    );
    if (!tx.committed) throw new Error("코인 부족 또는 이미 베팅");
    horseBetAmount = 0;
    horseSelectedId = null;
    if (typeof markGamePlayed === 'function') markGamePlayed('horserace');
    toast("베팅 완료!", "success");
  } catch (err) {
    toast(err.message || "베팅 실패", "error");
  } finally {
    _horsePending = false;
  }
}

// ============================
//  레이스 & 정산
// ============================
function handleHorseRacing(h) {
  if (h.status !== "racing") {
    _horseRaceStartedFor = null;
    return;
  }
  if (_horseRaceStartedFor === h.round) return;
  _horseRaceStartedFor = h.round;

  const closedAt = h.closedAt || Date.now();
  const remaining = Math.max(0, HORSERACE_RACE_MS - (Date.now() - closedAt));

  if (_horseRaceTimer) clearTimeout(_horseRaceTimer);
  // 0.1초마다 트랙 업데이트
  const tickEnd = Date.now() + remaining;
  const tick = setInterval(() => {
    const elapsed = HORSERACE_RACE_MS - Math.max(0, tickEnd - Date.now());
    document.querySelectorAll(".horse-track-bar-fill").forEach((el) => {
      const horseId = el.dataset.horse;
      const isWinner = h.winner === horseId;
      const pct = getHorseProgress(h.round, horseId, isWinner, elapsed);
      el.style.width = pct + "%";
      const runner = document.querySelector(
        `.horse-runner[data-horse-runner="${horseId}"]`,
      );
      if (runner) runner.style.left = pct + "%";
    });
    if (Date.now() >= tickEnd) clearInterval(tick);
  }, 100);

  _horseRaceTimer = setTimeout(() => {
    clearInterval(tick);
    tryResolveHorserace(h.round);
  }, remaining);
}

async function tryResolveHorserace(round) {
  if (window._saveOverride) {
    const h = store.horserace;
    if (!h || h.round !== round || h.status !== "racing") return;
    settleHorseFallback(h);
    renderHorserace();
    if (typeof renderAdminHorseracePanel === "function")
      renderAdminHorseracePanel();
    return;
  }

  const tx = await window._runTransaction(dbRef("store/horserace"), (data) => {
    if (!data) return;
    if (data.round !== round) return;
    if (data.status !== "racing") return;
    data.status = "done";
    data.resolvedAt = Date.now();
    const horses = Array.isArray(data.horses)
      ? data.horses
      : Object.values(data.horses || {});
    const winnerHorse = horses.find((x) => x.id === data.winner);
    const hist = Array.isArray(data.history)
      ? data.history
      : Object.values(data.history || {});
    hist.push({
      round,
      winner: data.winner,
      name: winnerHorse?.name,
      emoji: winnerHorse?.emoji,
      odds: winnerHorse?.odds,
      ts: Date.now(),
    });
    data.history = hist;
    return data;
  });
  if (!tx.committed) return;

  const h = tx.snapshot.val();
  await distributeHorsePayouts(round, h.winner, h.horses);
}

async function distributeHorsePayouts(round, winnerId, horsesRaw) {
  const horses = Array.isArray(horsesRaw)
    ? horsesRaw
    : Object.values(horsesRaw || {});
  const winnerHorse = horses.find((x) => x.id === winnerId);
  if (!winnerHorse) return;
  const odds = parseFloat(winnerHorse.odds) || 1;

  for (const uid of Object.keys(store.users)) {
    const u = store.users[uid];
    const bet = (u.horseraceBets || {})[round];
    if (!bet || bet.paid) continue;
    const win = bet.horseId === winnerId ? Math.round(bet.amount * odds) : 0;

    try {
      await window._runTransaction(dbRef("store/users/" + uid), (data) => {
        if (!data) return;
        const existing = (data.horseraceBets || {})[round];
        if (!existing || existing.paid) return;
        if (win > 0) data.coins = (data.coins || 0) + win;
        data.horseraceBets[round].paid = true;
        data.horseraceBets[round].won = win;
        return data;
      });
    } catch (e) {
      console.warn("[horserace] payout skipped:", uid, e?.message);
    }
  }
}

function settleHorseFallback(h) {
  const round = h.round;
  const winnerId = h.winner;
  const horses = Array.isArray(h.horses) ? h.horses : Object.values(h.horses || {});
  const winnerHorse = horses.find((x) => x.id === winnerId);
  const odds = parseFloat(winnerHorse?.odds) || 1;

  h.status = "done";
  h.resolvedAt = Date.now();
  const hist = Array.isArray(h.history) ? h.history : [];
  hist.push({
    round,
    winner: winnerId,
    name: winnerHorse?.name,
    emoji: winnerHorse?.emoji,
    odds: winnerHorse?.odds,
    ts: Date.now(),
  });
  h.history = hist;

  for (const uid of Object.keys(store.users)) {
    const u = store.users[uid];
    const bet = (u.horseraceBets || {})[round];
    if (!bet || bet.paid) continue;
    if (bet.horseId === winnerId) {
      const win = Math.round(bet.amount * odds);
      u.coins = (u.coins || 0) + win;
      bet.won = win;
    }
    bet.paid = true;
  }
  localStorage.setItem("snackbet_store", JSON.stringify(store));
}

// ============================
//  관리자 경마 패널
// ============================
function renderAdminHorseracePanel() {
  const el = document.getElementById("admin-horserace-panel");
  if (!el) return;

  const h = getHorserace();
  const status = h.status;
  const round = h.round;

  let totalBets = 0;
  let totalCoins = 0;
  const horseStats = {};
  Object.values(store.users).forEach((u) => {
    const b = (u.horseraceBets || {})[round];
    if (!b) return;
    totalBets++;
    totalCoins += b.amount;
    horseStats[b.horseId] = (horseStats[b.horseId] || 0) + b.amount;
  });

  const horsesEditHtml = h.horses
    .map(
      (horse, i) => `
    <div class="horse-edit-row">
      <input type="text" value="${escHtml(horse.emoji || "🐎")}" maxlength="4"
        onchange="adminEditHorse(${i}, 'emoji', this.value)"
        style="width:42px;padding:0.3rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:1rem;text-align:center">
      <input type="text" value="${escHtml(horse.name)}" maxlength="12"
        onchange="adminEditHorse(${i}, 'name', this.value)"
        style="flex:1;padding:0.3rem 0.5rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem">
      <span style="font-size:0.7rem;color:var(--text-muted)">×</span>
      <input type="number" value="${horse.odds}" min="1" step="0.1"
        onchange="adminEditHorse(${i}, 'odds', this.value)"
        style="width:50px;padding:0.3rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem;text-align:center">
      <span style="font-size:0.7rem;color:var(--coin);min-width:40px;text-align:right">${horseStats[horse.id] || 0}🪙</span>
      <button class="btn btn-danger btn-sm" style="padding:0.2rem 0.4rem;font-size:0.7rem" onclick="adminRemoveHorse(${i})">×</button>
    </div>`
    )
    .join("");

  let actionHtml = "";
  if (status === "idle" || status === "done") {
    actionHtml = `<button class="btn btn-primary" onclick="adminHorseraceNewRound()">🐎 새 라운드 시작</button>`;
  } else if (status === "open") {
    const horsePicker = h.horses
      .map(
        (horse) => `
      <option value="${horse.id}">${horse.emoji || "🐎"} ${horse.name} ×${horse.odds}</option>`
      )
      .join("");
    actionHtml = `
      <div style="display:flex;gap:0.4rem;align-items:center;margin-bottom:0.5rem">
        <span style="font-size:0.78rem;color:var(--text-muted)">우승마</span>
        <select id="admin-horse-winner" style="flex:1;padding:0.4rem;background:var(--surface2);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem">
          <option value="">자동 선택 (가중치)</option>
          ${horsePicker}
        </select>
      </div>
      <button class="btn btn-accent" onclick="adminHorseraceStartRace()">🏁 마감 & 레이스 시작</button>`;
  } else if (status === "racing") {
    actionHtml = `<div style="text-align:center;padding:0.5rem;color:var(--accent2);font-weight:800">🏁 레이스 중...</div>`;
  }

  el.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
      <div style="font-family:'Jua',sans-serif;font-size:1.3rem">라운드 ${round}</div>
      <span style="font-size:0.7rem;padding:0.2rem 0.6rem;border-radius:20px;font-weight:800;
        background:${status === "open" ? "rgba(6,214,160,0.15)" : "rgba(255,255,255,0.05)"};
        color:${status === "open" ? "var(--accent3)" : "var(--text-muted)"}">
        ${status === "open" ? "● 베팅" : status === "racing" ? "🏁 레이스" : status === "done" ? "● 종료" : "⏸ 대기"}
      </span>
    </div>
    <div style="font-size:0.7rem;font-weight:800;color:var(--text-muted);margin-bottom:0.3rem;text-transform:uppercase;letter-spacing:0.05em">
      출전 말 (${h.horses.length}마리)
    </div>
    ${horsesEditHtml}
    ${
      h.horses.length < 6
        ? `<button class="btn btn-secondary btn-sm" onclick="adminAddHorse()" style="margin-top:0.4rem">+ 말 추가</button>`
        : ""
    }
    <div style="display:flex;gap:0.5rem;margin:0.75rem 0">
      <div class="stat-box" style="flex:1"><div class="stat-val">${totalBets}</div><div class="stat-label">베팅자</div></div>
      <div class="stat-box" style="flex:1"><div class="stat-val" style="color:var(--coin)">${totalCoins}</div><div class="stat-label">총 코인</div></div>
    </div>
    ${actionHtml}
    ${typeof renderScheduleEditor === "function" ? renderScheduleEditor("horserace", h.schedule) : ""}`;
}

async function adminHorseraceNewRound() {
  const h = getHorserace();
  const next = (h.round || 0) + 1;
  const horses = h.horses && h.horses.length ? h.horses : DEFAULT_HORSES.map((x) => ({ ...x }));
  const data = {
    round: next,
    status: "open",
    horses,
    winner: null,
    closedAt: null,
    resolvedAt: null,
    openedAt: Date.now(),
    history: h.history || [],
  };
  if (window._saveOverride) {
    store.horserace = data;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`경마 라운드 ${next} 오픈!`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("horserace_open", `라운드 ${next} 오픈`);
    renderAdminHorseracePanel();
    return;
  }
  try {
    await window._update(dbRef("store/horserace"), data);
    toast(`경마 라운드 ${next} 오픈!`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("horserace_open", `라운드 ${next} 오픈`);
  } catch (e) {
    toast("실패: " + (e.message || ""), "error");
  }
}

async function adminHorseraceStartRace() {
  const h = getHorserace();
  if (h.status !== "open") return;

  // 우승마 결정 (관리자 선택 or 가중치 자동)
  const sel = document.getElementById("admin-horse-winner")?.value;
  let winner;
  if (sel) {
    winner = sel;
  } else {
    // 가중치: 1 / odds (낮은 배당이 더 자주 이김)
    const weights = h.horses.map((x) => 1 / Math.max(0.1, parseFloat(x.odds) || 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    winner = h.horses[0].id;
    for (let i = 0; i < h.horses.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        winner = h.horses[i].id;
        break;
      }
    }
  }

  if (window._saveOverride) {
    store.horserace.status = "racing";
    store.horserace.winner = winner;
    store.horserace.closedAt = Date.now();
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    const wHorse = h.horses.find((x) => x.id === winner);
    toast(`🏁 출발! 우승: ${wHorse?.name}`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("horserace_race", `라운드 ${h.round}: ${wHorse?.name} 우승`);
    setTimeout(() => {
      const cur = store.horserace;
      if (cur && cur.status === "racing") {
        settleHorseFallback(cur);
        renderAdminHorseracePanel();
        renderHorserace();
      }
    }, HORSERACE_RACE_MS);
    renderAdminHorseracePanel();
    return;
  }

  try {
    await window._update(dbRef("store/horserace"), {
      status: "racing",
      winner,
      closedAt: Date.now(),
    });
    const wHorse = h.horses.find((x) => x.id === winner);
    toast(`🏁 출발! 우승: ${wHorse?.name}`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("horserace_race", `라운드 ${h.round}: ${wHorse?.name} 우승`);
  } catch (e) {
    toast("실패", "error");
  }
}

async function adminEditHorse(idx, field, val) {
  const h = getHorserace();
  const horses = [...h.horses];
  if (!horses[idx]) return;
  if (field === "odds") {
    const n = parseFloat(val);
    if (isNaN(n) || n <= 0) return;
    horses[idx][field] = Math.round(n * 10) / 10;
  } else {
    horses[idx][field] = val.trim() || (field === "emoji" ? "🐎" : "?");
  }
  if (window._saveOverride) {
    store.horserace.horses = horses;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    return;
  }
  await window._set(dbRef("store/horserace/horses"), horses);
}

async function adminAddHorse() {
  const h = getHorserace();
  if (h.horses.length >= 6) {
    toast("최대 6마리", "error");
    return;
  }
  const horses = [
    ...h.horses,
    { id: "h" + Date.now(), name: "새 말", emoji: "🐎", odds: 5 },
  ];
  if (window._saveOverride) {
    store.horserace.horses = horses;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderAdminHorseracePanel();
    return;
  }
  await window._set(dbRef("store/horserace/horses"), horses);
}

async function adminRemoveHorse(idx) {
  const h = getHorserace();
  if (h.horses.length <= 3) {
    toast("최소 3마리", "error");
    return;
  }
  const horses = h.horses.filter((_, i) => i !== idx);
  if (window._saveOverride) {
    store.horserace.horses = horses;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderAdminHorseracePanel();
    return;
  }
  await window._set(dbRef("store/horserace/horses"), horses);
}
