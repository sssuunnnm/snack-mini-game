// ============================
//  ADMIN V2 — 게임 ON/OFF 토글 시스템
// ============================
const GAME_TOGGLES_META = [
  { key: "snack", label: "간식 베팅", emoji: "🎯" },
  { key: "holdjak", label: "홀짝", emoji: "🎲" },
  { key: "slot", label: "슬롯", emoji: "🎰" },
  { key: "hilo", label: "하이로우", emoji: "🃏" },
  { key: "blackjack", label: "블랙잭", emoji: "♠️" },
  { key: "claw", label: "인형뽑기", emoji: "🧸" },
  { key: "plinko", label: "플린코", emoji: "🔵" },
  { key: "tournament", label: "토너먼트", emoji: "🏆" },
  { key: "roulette", label: "룰렛", emoji: "🎡" },
  { key: "horserace", label: "경마", emoji: "🐎" },
  { key: "lottery", label: "복권", emoji: "🎟️" },
  { key: "stock", label: "주식", emoji: "📈" },
];

function renderGameToggles() {
  const el = document.getElementById("admin-game-toggles");
  if (!el) return;
  el.innerHTML = GAME_TOGGLES_META.map((g) => {
    const on = isGameOn(g.key);
    return `
      <div class="game-toggle-item ${on ? "on" : "off"}">
        <div class="game-toggle-label">
          <span class="game-toggle-emoji">${g.emoji}</span>
          <span>${g.label}</span>
        </div>
        <label class="toggle">
          <input type="checkbox" ${on ? "checked" : ""}
            onchange="setGameToggle('${g.key}', this.checked)">
          <span class="toggle-slider"></span>
        </label>
      </div>`;
  }).join("");
}

async function setGameToggle(key, on) {
  const meta = GAME_TOGGLES_META.find((g) => g.key === key);
  if (!meta) return;

  if (window._saveOverride) {
    if (!store.gameToggles) store.gameToggles = {};
    store.gameToggles[key] = on;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`${meta.emoji} ${meta.label} ${on ? "ON" : "OFF"}`, "success");
    renderGameToggles();
    return;
  }

  try {
    await window._update(dbRef("store/gameToggles"), { [key]: on });
    toast(`${meta.emoji} ${meta.label} ${on ? "ON" : "OFF"}`, "success");
  } catch (e) {
    toast("토글 저장 실패", "error");
    renderGameToggles();
  }
}

// ============================
//  가입 초대코드
// ============================
function renderInviteCodeSection() {
  const el = document.getElementById("admin-invite-panel");
  if (!el) return;

  const code = store.settings?.inviteCode || "";
  const statusHtml = code
    ? `<span style="color:var(--accent3);font-weight:800">● 활성</span> — 현재 코드:
       <code style="background:var(--surface2);padding:0.15rem 0.45rem;border-radius:6px;
         font-size:0.85rem;color:var(--accent2);letter-spacing:0.05em">${escHtml(code)}</code>`
    : `<span style="color:var(--text-muted);font-weight:800">○ 비활성</span> — 코드 없음 (누구나 가입 가능)`;

  el.innerHTML = `
    <div style="font-size:0.78rem;margin-bottom:0.6rem;line-height:1.6">
      ${statusHtml}
    </div>
    <div class="input-group">
      <label>새 초대코드</label>
      <input type="text" id="invite-code-input" placeholder="예: 2026snack"
        maxlength="20" value="${escHtml(code)}" autocomplete="off">
    </div>
    <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
      <button class="btn btn-primary btn-sm" onclick="setInviteCode()">💾 코드 저장</button>
      ${code ? `<button class="btn btn-danger btn-sm" onclick="clearInviteCode()">🗑️ 코드 해제</button>` : ""}
    </div>
    <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.6rem;line-height:1.6">
      💡 신규 가입 시에만 코드 검증 (기존 유저는 영향 없음)<br>
      트롤 의심 시 코드 변경 → 신규 가입 차단
    </div>`;
}

async function setInviteCode() {
  const input = document.getElementById("invite-code-input");
  const code = (input?.value || "").trim();
  if (!code) {
    toast("코드를 입력하세요 (해제하려면 '코드 해제' 클릭)", "error");
    return;
  }
  const prev = store.settings?.inviteCode || "";
  if (code === prev) {
    toast("기존 코드와 동일합니다", "");
    return;
  }

  if (window._saveOverride) {
    if (!store.settings) store.settings = {};
    store.settings.inviteCode = code;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`🔐 초대코드 변경: ${code}`, "success");
    await logAdminAction("invite_code_set", `초대코드 변경: ${prev || "(없음)"} → ${code}`);
    renderInviteCodeSection();
    return;
  }

  try {
    await window._update(dbRef("store/settings"), { inviteCode: code });
    toast(`🔐 초대코드 변경: ${code}`, "success");
    await logAdminAction("invite_code_set", `초대코드 변경: ${prev || "(없음)"} → ${code}`);
  } catch (e) {
    toast("코드 저장 실패", "error");
  }
}

async function clearInviteCode() {
  if (!confirm("초대코드를 해제할까요?\n해제 시 누구나 가입할 수 있습니다.")) return;
  const prev = store.settings?.inviteCode || "";

  if (window._saveOverride) {
    if (!store.settings) store.settings = {};
    store.settings.inviteCode = "";
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("🔓 초대코드 해제됨", "success");
    await logAdminAction("invite_code_clear", `초대코드 해제 (이전: ${prev})`);
    renderInviteCodeSection();
    return;
  }

  try {
    await window._update(dbRef("store/settings"), { inviteCode: "" });
    toast("🔓 초대코드 해제됨", "success");
    await logAdminAction("invite_code_clear", `초대코드 해제 (이전: ${prev})`);
  } catch (e) {
    toast("코드 해제 실패", "error");
  }
}

// ============================
//  공지 발송
// ============================
// 공지는 재사용하지 않으므로 최근 N개만 보관하고 나머지는 자동 삭제한다.
const NOTICE_KEEP = 5;

function renderNoticeSection() {
  const el = document.getElementById("admin-notice-panel");
  if (!el) return;

  const notices = window._notices || {};
  const list = Object.entries(notices).sort(
    (a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0)
  );
  const displayed = list.slice(0, NOTICE_KEEP);

  const listHtml = displayed.length
    ? displayed
        .map(([id, n]) => {
          const dt = new Date(n.createdAt || 0);
          const dateStr = dt.toLocaleString("ko-KR", {
            month: "numeric",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
          return `
        <div class="notice-row">
          <div style="flex:1;min-width:0">
            <div style="font-weight:800;font-size:0.88rem;word-break:break-word">${escHtml(n.title || "")}</div>
            ${n.body ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.2rem;line-height:1.5;word-break:break-word">${escHtml(n.body)}</div>` : ""}
            <div style="font-size:0.68rem;color:var(--text-muted);margin-top:0.35rem">
              ${dateStr} · ${escHtml(n.createdBy || "관리자")}
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:0.3rem;align-items:flex-end;flex-shrink:0">
            <span style="font-size:0.66rem;padding:0.2rem 0.5rem;border-radius:10px;font-weight:800;
              background:${n.isActive ? "rgba(6,214,160,0.15)" : "rgba(167,169,190,0.15)"};
              color:${n.isActive ? "var(--accent3)" : "var(--text-muted)"}">
              ${n.isActive ? "● 활성" : "○ 비활성"}
            </span>
            ${
              n.isActive
                ? `<button class="btn btn-secondary btn-sm" style="padding:0.25rem 0.5rem;font-size:0.7rem" onclick="deactivateNotice('${id}')">비활성화</button>`
                : `<button class="btn btn-danger btn-sm" style="padding:0.25rem 0.5rem;font-size:0.7rem" onclick="deleteNotice('${id}')">삭제</button>`
            }
          </div>
        </div>`;
        })
        .join("")
    : `<div style="color:var(--text-muted);font-size:0.78rem;text-align:center;padding:0.6rem">등록된 공지 없음</div>`;

  el.innerHTML = `
    <div class="input-group">
      <label>제목</label>
      <input type="text" id="notice-title-input" placeholder="공지 제목 (최대 40자)" maxlength="40">
    </div>
    <div class="input-group">
      <label>본문 (선택)</label>
      <textarea id="notice-body-input" placeholder="본문 내용 (선택, 최대 200자)" maxlength="200"
        style="width:100%;padding:0.7rem 1rem;background:var(--surface2);border:1px solid var(--border);
          border-radius:8px;color:var(--text);font-family:'Nanum Gothic',sans-serif;font-size:0.9rem;
          outline:none;resize:vertical;min-height:60px"></textarea>
    </div>
    <button class="btn btn-primary" onclick="sendNotice()">📢 전체 발송</button>
    <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.5rem;line-height:1.6">
      💡 발송 즉시 모든 유저 화면 상단에 배너로 표시됩니다
    </div>

    <div class="divider"></div>
    <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.4rem;font-weight:800;
      text-transform:uppercase;letter-spacing:0.05em">
      공지 목록 (최근 ${displayed.length}개)
    </div>
    ${listHtml}`;
}

async function sendNotice() {
  const titleEl = document.getElementById("notice-title-input");
  const bodyEl = document.getElementById("notice-body-input");
  const title = (titleEl?.value || "").trim();
  const body = (bodyEl?.value || "").trim();

  if (!title) {
    toast("제목을 입력하세요", "error");
    return;
  }

  const noticeId = Date.now() + "_" + Math.random().toString(36).slice(2, 6);
  const data = {
    title,
    body,
    createdAt: Date.now(),
    createdBy: getAdminId(),
    isActive: true,
  };

  if (window._saveOverride) {
    if (!window._notices) window._notices = {};
    window._notices[noticeId] = data;
    localStorage.setItem("snackbet_notices", JSON.stringify(window._notices));
    await pruneOldNotices();
    titleEl.value = "";
    bodyEl.value = "";
    toast(`📢 공지 발송: ${title}`, "success");
    await logAdminAction("notice_send", `공지: ${title}`);
    renderNoticeSection();
    renderNoticeBanner();
    return;
  }

  try {
    await window._set(dbRef(`notices/${noticeId}`), data);
    await pruneOldNotices({ id: noticeId, data });
    titleEl.value = "";
    bodyEl.value = "";
    toast(`📢 공지 발송: ${title}`, "success");
    await logAdminAction("notice_send", `공지: ${title}`);
  } catch (e) {
    toast("공지 발송 실패", "error");
  }
}

// 최근 NOTICE_KEEP개만 남기고 오래된 공지를 삭제한다.
// extra: 방금 발송해 아직 구독에 반영되지 않았을 수 있는 공지({id, data})
async function pruneOldNotices(extra) {
  const notices = { ...(window._notices || {}) };
  if (extra) notices[extra.id] = extra.data;
  const sorted = Object.entries(notices).sort(
    (a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0)
  );
  const overflow = sorted.slice(NOTICE_KEEP).map(([id]) => id);
  if (!overflow.length) return;

  if (window._saveOverride) {
    overflow.forEach((id) => delete window._notices[id]);
    localStorage.setItem("snackbet_notices", JSON.stringify(window._notices));
    return;
  }

  const updates = {};
  overflow.forEach((id) => (updates[id] = null));
  try {
    await window._update(dbRef("notices"), updates);
  } catch (e) {
    console.warn("[notice] prune failed:", e?.message);
  }
}

async function deactivateNotice(id) {
  const n = (window._notices || {})[id];
  if (!n) return;

  if (window._saveOverride) {
    window._notices[id].isActive = false;
    localStorage.setItem("snackbet_notices", JSON.stringify(window._notices));
    toast("공지 비활성화", "success");
    await logAdminAction("notice_off", `공지 비활성: ${n.title}`);
    renderNoticeSection();
    renderNoticeBanner();
    return;
  }

  try {
    await window._update(dbRef(`notices/${id}`), { isActive: false });
    toast("공지 비활성화", "success");
    await logAdminAction("notice_off", `공지 비활성: ${n.title}`);
  } catch (e) {
    toast("실패", "error");
  }
}

async function deleteNotice(id) {
  const n = (window._notices || {})[id];
  if (!n) return;
  if (!confirm(`"${n.title}" 공지를 영구 삭제할까요?`)) return;

  if (window._saveOverride) {
    delete window._notices[id];
    localStorage.setItem("snackbet_notices", JSON.stringify(window._notices));
    toast("공지 삭제됨", "success");
    await logAdminAction("notice_delete", `공지 삭제: ${n.title}`);
    renderNoticeSection();
    return;
  }

  try {
    await window._remove(dbRef(`notices/${id}`));
    toast("공지 삭제됨", "success");
    await logAdminAction("notice_delete", `공지 삭제: ${n.title}`);
  } catch (e) {
    toast("실패", "error");
  }
}

// ============================
//  관리자 로그 (쓰기 헬퍼)
// ============================
function getAdminId() {
  return window._auth?.currentUser?.email || "관리자";
}

async function logAdminAction(action, detail) {
  const logId = Date.now() + "_" + Math.random().toString(36).slice(2, 6);
  const entry = {
    action,
    detail,
    ts: Date.now(),
    admin: getAdminId(),
  };

  if (window._saveOverride) {
    if (!window._adminLogs) window._adminLogs = {};
    window._adminLogs[logId] = entry;
    localStorage.setItem(
      "snackbet_adminLogs",
      JSON.stringify(window._adminLogs)
    );
    // 어드민 페이지가 활성이면 즉시 갱신
    const active = document.querySelector(".page.active");
    if (active?.id === "page-admin" && typeof renderAdminLogs === "function") {
      renderAdminLogs();
    }
    return;
  }

  try {
    await window._set(dbRef(`adminLogs/${logId}`), entry);
  } catch (e) {
    console.warn("[adminLog] failed:", e?.message);
  }
}

// ============================
//  유저 코인/볼 ± 조정 (delta)
// ============================
async function adminAdjustCoins(uid) {
  const u = store.users[uid];
  if (!u) return;
  const nick = u.nick || uid;
  const cur = u.coins || 0;
  const input = prompt(
    `${nick}의 코인 조정량을 입력하세요\n양수=추가, 음수=차감\n현재: 🪙 ${cur}`
  );
  if (input === null) return;
  const delta = parseInt(input);
  if (isNaN(delta)) {
    toast("올바른 숫자를 입력해주세요", "error");
    return;
  }
  if (delta === 0) {
    toast("0은 변경할 값이 없어요", "");
    return;
  }

  if (window._saveOverride) {
    const next = Math.max(0, cur + delta);
    store.users[uid].coins = next;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    await logAdminAction("coin_adjust", `${nick}: ${delta > 0 ? "+" : ""}${delta} → 🪙 ${next}`);
    toast(`${nick} 🪙 ${cur} → ${next}`, "success");
    renderAdminUsers();
    return;
  }

  try {
    const tx = await window._runTransaction(
      dbRef("store/users/" + uid),
      (userData) => {
        if (!userData) return;
        userData.coins = Math.max(0, (userData.coins || 0) + delta);
        return userData;
      }
    );
    if (!tx.committed) throw new Error("트랜잭션 실패");
    const next = tx.snapshot.val().coins;
    await logAdminAction("coin_adjust", `${nick}: ${delta > 0 ? "+" : ""}${delta} → 🪙 ${next}`);
    toast(`${nick} 🪙 → ${next}`, "success");
  } catch (e) {
    toast("코인 조정 실패", "error");
  }
}

async function adminAdjustBalls(uid) {
  const u = store.users[uid];
  if (!u) return;
  const nick = u.nick || uid;
  const cur = u.balls || 0;
  const input = prompt(
    `${nick}의 볼 조정량을 입력하세요\n양수=추가, 음수=차감\n현재: 🎳 ${cur}`
  );
  if (input === null) return;
  const delta = parseInt(input);
  if (isNaN(delta)) {
    toast("올바른 숫자를 입력해주세요", "error");
    return;
  }
  if (delta === 0) {
    toast("0은 변경할 값이 없어요", "");
    return;
  }

  if (window._saveOverride) {
    const next = Math.max(0, cur + delta);
    store.users[uid].balls = next;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    await logAdminAction("balls_adjust", `${nick}: ${delta > 0 ? "+" : ""}${delta} → 🎳 ${next}`);
    toast(`${nick} 🎳 ${cur} → ${next}`, "success");
    renderAdminUsers();
    return;
  }

  try {
    const tx = await window._runTransaction(
      dbRef("store/users/" + uid),
      (userData) => {
        if (!userData) return;
        userData.balls = Math.max(0, (userData.balls || 0) + delta);
        return userData;
      }
    );
    if (!tx.committed) throw new Error("트랜잭션 실패");
    const next = tx.snapshot.val().balls;
    await logAdminAction("balls_adjust", `${nick}: ${delta > 0 ? "+" : ""}${delta} → 🎳 ${next}`);
    toast(`${nick} 🎳 → ${next}`, "success");
  } catch (e) {
    toast("볼 조정 실패", "error");
  }
}

// ============================
//  실시간 관리자 로그
// ============================
const LOG_FILTERS = [
  { key: "all", label: "전체", emoji: "📋" },
  { key: "user", label: "코인·볼", emoji: "💰" },
  { key: "game", label: "게임", emoji: "🎰" },
  { key: "notice", label: "공지", emoji: "📢" },
  { key: "etc", label: "기타", emoji: "🔧" },
];

const ACTION_LABELS = {
  coin_set: "코인 설정",
  coin_adjust: "코인 ±",
  balls_set: "볼 설정",
  balls_adjust: "볼 ±",
  user_remove: "유저 삭제",
  notice_send: "공지 발송",
  notice_off: "공지 비활성",
  notice_delete: "공지 삭제",
  invite_code_set: "초대코드 설정",
  invite_code_clear: "초대코드 해제",
  operating_hours: "전역 운영 시간",
  horserace_schedule: "경마 자동운영",
  lottery_schedule: "복권 자동운영",
  holdjak_schedule: "홀짝 자동운영",
  betting_schedule: "베팅 자동운영",
  raffle_create: "추첨 생성",
  raffle_draw: "추첨 진행",
  raffle_cancel: "추첨 취소",
  raffle_delete: "추첨 삭제",
  stock_delist: "주식 상장폐지",
};

const CATEGORY_COLORS = {
  user: "var(--coin)",
  game: "var(--accent3)",
  notice: "var(--accent)",
  etc: "var(--text-muted)",
};

function getLogCategory(action) {
  if (!action) return "etc";
  if (
    action.startsWith("coin_") ||
    action.startsWith("balls_") ||
    action === "user_remove"
  )
    return "user";
  if (action.startsWith("notice_")) return "notice";
  if (
    /^(roulette|horserace|lottery|stock|holdjak|slot|tournament|pvp|exchange|snack|bet|raffle)/.test(
      action
    )
  )
    return "game";
  return "etc";
}

let _adminLogFilter = "all";

function setAdminLogFilter(key) {
  _adminLogFilter = key;
  renderAdminLogs();
}

function renderAdminLogs() {
  const el = document.getElementById("admin-logs-panel");
  if (!el) return;

  const logs = window._adminLogs || {};
  const entries = Object.entries(logs)
    .map(([id, log]) => ({ id, ...log }))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));

  const counts = {};
  LOG_FILTERS.forEach((f) => {
    counts[f.key] =
      f.key === "all"
        ? entries.length
        : entries.filter((l) => getLogCategory(l.action) === f.key).length;
  });

  const filtered =
    _adminLogFilter === "all"
      ? entries
      : entries.filter((l) => getLogCategory(l.action) === _adminLogFilter);
  const displayed = filtered.slice(0, 50);

  const filterBtns = LOG_FILTERS.map((f) => {
    const isActive = _adminLogFilter === f.key;
    return `
      <button onclick="setAdminLogFilter('${f.key}')"
        style="flex:0 0 auto;padding:0.35rem 0.6rem;border-radius:8px;
          border:1px solid ${isActive ? "var(--accent2)" : "var(--border)"};
          background:${isActive ? "rgba(255,209,102,0.15)" : "var(--surface2)"};
          color:${isActive ? "var(--accent2)" : "var(--text-muted)"};
          font-size:0.72rem;font-weight:800;cursor:pointer;white-space:nowrap">
        ${f.emoji} ${f.label}${counts[f.key] ? ` (${counts[f.key]})` : ""}
      </button>`;
  }).join("");

  const rowsHtml = displayed.length
    ? displayed
        .map((log) => {
          const cat = getLogCategory(log.action);
          const color = CATEGORY_COLORS[cat];
          const actionLabel = ACTION_LABELS[log.action] || log.action || "?";
          const dt = new Date(log.ts || 0);
          const timeStr = dt.toLocaleString("ko-KR", {
            month: "numeric",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          });
          return `
        <div class="admin-log-row">
          <div class="admin-log-time">${timeStr}</div>
          <div class="admin-log-tag" style="background:${color};color:var(--bg)">${escHtml(actionLabel)}</div>
          <div class="admin-log-detail">${escHtml(log.detail || "")}</div>
          <div class="admin-log-admin" title="${escHtml(log.admin || "")}">${escHtml(log.admin || "")}</div>
        </div>`;
        })
        .join("")
    : `<div style="color:var(--text-muted);font-size:0.78rem;text-align:center;padding:1rem">
        ${entries.length === 0 ? "아직 기록된 액션이 없습니다" : "이 필터에 맞는 기록이 없습니다"}
      </div>`;

  el.innerHTML = `
    <div class="admin-log-filters">${filterBtns}</div>
    <div style="font-size:0.68rem;color:var(--text-muted);margin:0.4rem 0 0.3rem">
      ${filtered.length}건 중 ${displayed.length}건 표시 · 최신순
    </div>
    <div class="admin-log-list">${rowsHtml}</div>
    ${filtered.length > 50 ? `<div style="font-size:0.66rem;color:var(--text-muted);text-align:center;margin-top:0.4rem">최신 50건만 표시</div>` : ""}`;
}
