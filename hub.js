// ============================
//  GAME HUB
// ============================
const HUB_GAMES = [
  {
    tab: "holdjak",
    icon: "🎲",
    name: "홀짝",
    desc: "숫자가 홀수일까, 짝수일까?",
    gameKey: "holdjak",
  },
  {
    tab: "slot",
    icon: "🎰",
    name: "슬롯머신",
    desc: "릴을 돌려 잭팟을 노려라!",
    gameKey: "slot",
  },
  {
    tab: "hilo",
    icon: "🃏",
    name: "하이로우",
    desc: "다음 카드가 높을까, 낮을까?",
    gameKey: "hilo",
  },
  {
    tab: "blackjack",
    icon: "♠️",
    name: "블랙잭",
    desc: "21에 가장 가까운 패를 만들어라",
    gameKey: "blackjack",
  },
  {
    tab: "claw",
    icon: "🧸",
    name: "인형뽑기",
    desc: "3x3 빙고로 코인을 획득하자",
    gameKey: "claw",
  },
  {
    tab: "plinko",
    icon: "🔵",
    name: "플린코",
    desc: "공을 떨어뜨려 배율에 도전",
    gameKey: "plinko",
  },
  {
    tab: "roulette",
    icon: "🎡",
    name: "룰렛",
    desc: "운명의 바퀴를 돌려라",
    gameKey: "roulette",
  },
  {
    tab: "horserace",
    icon: "🐎",
    name: "경마",
    desc: "말에 베팅하고 함께 응원!",
    gameKey: "horserace",
  },
  {
    tab: "lottery",
    icon: "🎟️",
    name: "복권",
    desc: "6개 숫자로 대박을 노려라",
    gameKey: "lottery",
  },
  {
    tab: "stock",
    icon: "📈",
    name: "주식",
    desc: "시장을 분석하고 수익을 내자",
    gameKey: "stock",
  },
  {
    tab: "rescue",
    icon: "🆘",
    name: "긴급구조",
    desc: "코인이 없을 때 도움 요청",
    gameKey: null,
  },
];

function renderHub() {
  const grid = document.getElementById("hub-grid");
  if (!grid) return;

  grid.innerHTML = HUB_GAMES.map((g) => {
    const isEnabled =
      !g.gameKey ||
      typeof isGameOn !== "function" ||
      isGameOn(g.gameKey);

    return `
      <div class="hub-card${isEnabled ? "" : " hub-card-off"}" ${isEnabled ? `onclick="showTab('${g.tab}')"` : ""}>
        <div class="hub-card-icon">${g.icon}</div>
        <div class="hub-card-body">
          <div class="hub-card-name">${g.name}</div>
          <div class="hub-card-desc">${g.desc}</div>
        </div>
        ${!isEnabled ? '<div class="hub-card-badge">점검중</div>' : ""}
      </div>`;
  }).join("");
}
