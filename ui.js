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

function showTab(tab) {
  if (tab === "main") {
    showPage("main");
    renderMain();

  } else if (tab === "holdjak") {
    showPage("holdjak");
    renderHoldjak();

  } else if (tab === "slot") {
    showPage("slot");
    renderSlot();

  } else if (tab === "pvp") {
    showPage("pvp");
    renderPvp();
    checkPvpTurn();

  } else if (tab === "my") {
    showPage("my");
    renderMy();

  } else if (tab === "board") {
    showPage("board");
    renderBoard();

  } else if (tab === "exchange") {
    showPage("exchange");
    renderExchange();

  } else if (tab === "rescue") {
    showPage("rescue");
    renderRescue();

  } else if (
    tab === "roulette" ||
    tab === "horserace" ||
    tab === "lottery" ||
    tab === "stock"
  ) {
    toast("🛠 곧 오픈 예정인 게임입니다", "");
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
