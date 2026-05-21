// ============================
//  ADMIN V2 — 게임 ON/OFF 토글 시스템
// ============================
const GAME_TOGGLES_META = [
  { key: "snack", label: "간식 베팅", emoji: "🎯" },
  { key: "holdjak", label: "홀짝", emoji: "🎲" },
  { key: "slot", label: "슬롯", emoji: "🎰" },
  { key: "pvp", label: "PvP", emoji: "✊" },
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
//  공지 발송 (작업 5번에서 구현)
// ============================
function renderNoticeSection() {
  const el = document.getElementById("admin-notice-panel");
  if (!el) return;
  el.innerHTML = `
    <div style="color:var(--text-muted);font-size:0.82rem;text-align:center;
      padding:1.25rem 0.5rem;line-height:1.6">
      🚧 공지 발송 기능은 곧 추가됩니다<br>
      <span style="font-size:0.72rem">제목·본문 입력 → 전체 유저 상단 배너 표시</span>
    </div>`;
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
    if (!store.adminLogs) store.adminLogs = {};
    store.adminLogs[logId] = entry;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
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
//  실시간 관리자 로그 (작업 6번에서 구현)
// ============================
function renderAdminLogs() {
  const el = document.getElementById("admin-logs-panel");
  if (!el) return;
  el.innerHTML = `
    <div style="color:var(--text-muted);font-size:0.82rem;text-align:center;
      padding:1.25rem 0.5rem;line-height:1.6">
      🚧 관리자 액션 로그는 곧 추가됩니다<br>
      <span style="font-size:0.72rem">코인 조정 · 게임 진행 · 공지 발송 기록 표시</span>
    </div>`;
}
