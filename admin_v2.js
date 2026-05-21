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
