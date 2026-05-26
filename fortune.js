// ============================
//  FORTUNE CARD
// ============================
const FORTUNE_CARDS = [
  {
    name: "대길",
    emoji: "🌟",
    grade: "legendary",
    coins: 800,
    msg: "하늘이 돕는 최고의 운세! 오늘은 모든 것이 풀린다.",
  },
  {
    name: "길",
    emoji: "☀️",
    grade: "epic",
    coins: 700,
    msg: "맑고 밝은 기운이 가득. 좋은 일이 찾아온다.",
  },
  {
    name: "소길",
    emoji: "🌈",
    grade: "rare",
    coins: 600,
    msg: "작은 행운이 곳곳에 숨어있다. 눈을 크게 뜨자.",
  },
  {
    name: "평길",
    emoji: "🍃",
    grade: "uncommon",
    coins: 500,
    msg: "평온하고 안정적인 하루. 꾸준함이 빛을 발한다.",
  },
  {
    name: "중길",
    emoji: "🌙",
    grade: "uncommon",
    coins: 400,
    msg: "달빛처럼 은은한 행운. 노력이 헛되지 않으리.",
  },
  {
    name: "말",
    emoji: "🍂",
    grade: "common",
    coins: 300,
    msg: "바람이 방향을 바꾼다. 유연함이 필요한 날.",
  },
  {
    name: "소말",
    emoji: "🌫️",
    grade: "common",
    coins: 200,
    msg: "안개 속 같은 하루. 조급해하지 말고 기다려라.",
  },
  {
    name: "흉",
    emoji: "⚡",
    grade: "rare",
    coins: 100,
    msg: "시련이 곧 성장이다. 지금의 어려움을 버텨라.",
  },
];

// 뽑기 가중치 (common 많이, legendary 적게)
const FORTUNE_WEIGHTS = [3, 8, 12, 20, 20, 22, 20, 5]; // 합계 110

let fortuneFlipped = false;
let _selectedFortuneCard = null; // 선택된 카드 (onclick 파라미터 대신 모듈 변수로 관리)

function showFortunePage() {
  fortuneFlipped = false;
  renderFortunePage();
  showPage("fortune");
}

function renderFortunePage() {
  const grid = document.getElementById("fortune-card-grid");
  if (!grid) return;

  // 카드 12장 (실제 결과는 뽑을 때 결정)
  grid.innerHTML = Array.from(
    { length: 12 },
    (_, i) => `
    <div class="fortune-card" id="fcard-${i}" onclick="pickFortuneCard(${i})">
      <div class="fortune-card-inner">
        <div class="fortune-card-back">
          <div class="fortune-card-pattern">✦</div>
        </div>
        <div class="fortune-card-front"></div>
      </div>
    </div>`,
  ).join("");
}

function pickFortuneCard(idx) {
  if (fortuneFlipped) return;
  fortuneFlipped = true;

  // 가중치 기반 랜덤 선택
  const card = weightedRandom(FORTUNE_CARDS, FORTUNE_WEIGHTS);
  _selectedFortuneCard = card; // 모듈 변수에 저장 (클라이언트가 onclick으로 코인값을 조작하지 못하도록)

  // 선택한 카드만 뒤집기
  const el = document.getElementById(`fcard-${idx}`);
  el.classList.add("flipping");

  const front = el.querySelector(".fortune-card-front");
  front.innerHTML = `
    <div class="fortune-result-inner grade-${card.grade}">
      <div class="fortune-result-emoji">${card.emoji}</div>
      <div class="fortune-result-grade">${card.name}</div>
      <div class="fortune-result-coins">🪙 ${card.coins}</div>
    </div>`;

  // 나머지 카드 흐리게
  document.querySelectorAll(".fortune-card").forEach((c, i) => {
    if (i !== idx) c.classList.add("fortune-card-dim");
  });

  setTimeout(() => showFortuneResult(card), 1800);
}

function showFortuneResult(card) {
  const overlay = document.getElementById("fortune-result-overlay");
  overlay.innerHTML = `
    <div class="fortune-overlay-box grade-${card.grade}">
      <div class="fortune-overlay-emoji">${card.emoji}</div>
      <div class="fortune-overlay-name">${card.name}</div>
      <div class="fortune-overlay-msg">${card.msg}</div>
      <div class="fortune-overlay-coins">🪙 ${card.coins} 코인 획득</div>
      <button class="btn btn-accent" style="margin-top:1.5rem" onclick="claimFortune()">
        코인 받고 시작하기
      </button>
    </div>`;
  overlay.style.display = "flex";

  // 등급별 이펙트
  if (card.grade === "legendary") spawnStars();
}

async function claimFortune() {
  // 이미 surveyed 상태면 그냥 메인으로
  const u = store.users[currentUser];
  if (u && u.surveyed) { showPage("main"); renderMain(); return; }

  // 선택된 카드를 모듈 변수에서 읽음 (onclick 파라미터로 받지 않음)
  const card = _selectedFortuneCard;
  if (!card) return;

  // 코드 상수에서 카드 검증 (클라이언트가 임의 카드 이름을 넘기지 못하도록)
  const validCard = FORTUNE_CARDS.find((c) => c.name === card.name);
  if (!validCard) return;

  const btn = document.querySelector("#fortune-result-overlay .btn-accent");
  if (btn) btn.disabled = true;

  if (window._saveOverride) {
    if (u) {
      u.coins = validCard.coins;
      u.totalCoins = validCard.coins;
      u.surveyed = true;
      u.fortuneCard = { name: validCard.name, emoji: validCard.emoji, grade: validCard.grade };
    }
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    document.getElementById("fortune-result-overlay").style.display = "none";
    toast(`🪙 ${validCard.coins}코인 획득!`, "success");
    setTimeout(() => { showPage("main"); renderMain(); }, 600);
    return;
  }

  try {
    const txResult = await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (userData) => {
        if (!userData) return;
        if (userData.surveyed) return; // 이미 수령 → abort (멱등성)
        userData.coins = validCard.coins;
        userData.totalCoins = validCard.coins;
        userData.surveyed = true;
        userData.fortuneCard = {
          name: validCard.name,
          emoji: validCard.emoji,
          grade: validCard.grade,
        };
        return userData;
      },
    );

    if (!txResult.committed) {
      // 이미 수령한 경우
      showPage("main");
      renderMain();
      return;
    }

    document.getElementById("fortune-result-overlay").style.display = "none";
    toast(`🪙 ${validCard.coins}코인 획득!`, "success");
    setTimeout(() => { showPage("main"); renderMain(); }, 600);
  } catch (err) {
    toast(err.message || "오류가 발생했어요", "error");
    if (btn) btn.disabled = false;
  }
}

function weightedRandom(items, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function spawnStars() {
  for (let i = 0; i < 20; i++) {
    setTimeout(() => {
      const s = document.createElement("div");
      s.className = "fortune-star";
      s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;animation-delay:${Math.random() * 0.5}s`;
      s.textContent = "✦";
      document.getElementById("page-fortune").appendChild(s);
      setTimeout(() => s.remove(), 1500);
    }, i * 60);
  }
}
