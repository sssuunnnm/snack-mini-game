// ============================
//  PAGES / TABS
// ============================
function showPage(id) {
  document
    .querySelectorAll(".page")
    .forEach((p) => p.classList.remove("active"));
  document.getElementById("page-" + id).classList.add("active");
  window.scrollTo(0, 0);
}

// 탭 키 → 게임 토글 키 매핑 (매핑 없는 탭은 토글 체크 안 함)
const TAB_TO_GAME_KEY = {
  main: "snack",
  holdjak: "holdjak",
  slot: "slot",
  hilo: "hilo",
  blackjack: "blackjack",
  claw: "claw",
  plinko: "plinko",
  tournament: "tournament",
  roulette: "roulette",
  horserace: "horserace",
  lottery: "lottery",
  stock: "stock",
};

// 잠긴 게임은 사용자 네비게이션 바에서 자동으로 숨김 (관리자는 항상 표시)
function applyGameToggleVisibility() {
  if (typeof isGameOn !== "function") return;
  const isAdminSession = !currentUser;
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const onclick = btn.getAttribute("onclick") || "";
    const m = onclick.match(/showTab\(['"](\w+)['"]\)/);
    if (!m) return;
    const tab = m[1];
    const gameKey = TAB_TO_GAME_KEY[tab];
    if (!gameKey || isAdminSession) {
      btn.style.display = "";
      return;
    }
    btn.style.display = isGameOn(gameKey) ? "" : "none";
  });
}

function showTab(tab) {
  // 게임 토글 OFF 시 진입 차단 (관리자 currentUser === null 은 통과)
  const gameKey = TAB_TO_GAME_KEY[tab];
  if (
    gameKey &&
    currentUser &&
    typeof isGameOn === "function" &&
    !isGameOn(gameKey)
  ) {
    toast("🛠 현재 운영 중단된 게임입니다", "error");
    return;
  }

  applyGameToggleVisibility();
  if (tab === "main") {
    showPage("main");
    renderMain();

  } else if (tab === "holdjak") {
    showPage("holdjak");
    renderHoldjak();

  } else if (tab === "slot") {
    showPage("slot");
    renderSlot();

  } else if (tab === "hilo") {
    showPage("hilo");
    renderHilo();

  } else if (tab === "blackjack") {
    showPage("blackjack");
    renderBlackjack();

  } else if (tab === "claw") {
    showPage("claw");
    renderClaw();

  } else if (tab === "plinko") {
    showPage("plinko");
    renderPlinko();

  } else if (tab === "tournament") {
    showPage("tournament");
    renderTournament();
    checkTournamentTurn();

  } else if (tab === "my") {
    showPage("my");
    renderMy();

  } else if (tab === "exchange") {
    showPage("exchange");
    renderExchange();

  } else if (tab === "rescue") {
    showPage("rescue");
    renderRescue();

  } else if (tab === "roulette") {
    showPage("roulette");
    renderRoulette();

  } else if (tab === "horserace") {
    showPage("horserace");
    renderHorserace();

  } else if (tab === "lottery") {
    showPage("lottery");
    renderLottery();

  } else if (tab === "stock") {
    showPage("stock");
    renderStock();

  } else if (tab === "raffle") {
    showPage("raffle");
    if (typeof renderRaffle === "function") renderRaffle();

  } else if (tab === "achievements") {
    showPage("achievements");
    if (typeof renderAchievements === "function") renderAchievements();
  }
}

// ============================
//  TOAST
// ============================
let toastTimer;
function toast(msg, type = "") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

// ============================
//  HTML 이스케이프 (XSS 방지, 글로벌)
// ============================
function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ============================
//  NOTICE BANNER (모든 페이지 상단)
// ============================
function renderNoticeBanner() {
  const el = document.getElementById("notice-banner-container");
  if (!el) return;

  const notices = window._notices || {};
  const actives = Object.entries(notices)
    .filter(([, n]) => n && n.isActive)
    .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));

  if (!actives.length) {
    el.innerHTML = "";
    document.body.classList.remove("has-notice");
    return;
  }

  const [, n] = actives[0];
  el.innerHTML = `
    <div class="notice-banner">
      <div class="notice-banner-title">📢 ${escHtml(n.title)}</div>
      ${n.body ? `<div class="notice-banner-body">${escHtml(n.body)}</div>` : ""}
    </div>`;
  document.body.classList.add("has-notice");
}
