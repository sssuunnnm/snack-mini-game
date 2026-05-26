// ============================
//  CLAW BINGO (인형뽑기 빙고)
// ============================
// 3x3 도감 보드. 빈 칸을 조준해 집게를 내려 인형을 뽑고(성공률 기반),
// 한 줄(가로/세로/대각) 완성마다 보너스 코인, 9칸 풀하우스 시 잭팟 + 보드 리셋.
// 연속 실패가 쌓이면 확정 성공(천장). 보상은 라인/풀하우스에서만 지급.
//
// 상태는 store/users/{uid}/clawBingo 에 저장. 시도 비용은 즉시 차감, 모든 정산은
// Firebase 트랜잭션. 보상은 보드 완성 기준 고정이라 "운=비용 절감" 구조
// (운 좋으면 적게 쓰고 다 모음).

const CLAW_DOLLS = ["🧸", "🐰", "🐱", "🐶", "🐼", "🦊", "🐸", "🐥", "🦄"];
const CLAW_COST = 10; // 1회 시도 비용
const CLAW_SUCCESS_RATE = 0.45; // 기본 성공률
const CLAW_PITY = 5; // 연속 실패 N회 누적 시 다음 확정
const CLAW_LINE_REWARD = 15; // 라인 완성 보너스
const CLAW_JACKPOT = 60; // 풀하우스 잭팟
const CLAW_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // 가로
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // 세로
  [0, 4, 8], [2, 4, 6], // 대각
];

let clawBusy = false;
let clawTarget = null; // 조준한 빈 칸 인덱스 (로컬 전용)

function clawNormBoard(b) {
  const out = Array(9).fill(0);
  if (b) for (let i = 0; i < 9; i++) out[i] = b[i] ? 1 : 0;
  return out;
}
function clawNormLines(c) {
  const out = Array(8).fill(false);
  if (c) for (let i = 0; i < 8; i++) out[i] = !!c[i];
  return out;
}
function clawState() {
  const u = store.users[currentUser];
  return u && u.clawBingo ? u.clawBingo : null;
}

// ============================
//  RENDER
// ============================
function clawAim(i) {
  const board = clawNormBoard(clawState()?.board);
  if (board[i]) return; // 채워진 칸은 조준 불가
  clawTarget = i;
  renderClaw();
}

function renderClaw() {
  const u = store.users[currentUser];
  if (!u) return;

  const coinEl = document.getElementById("claw-coin");
  if (coinEl) coinEl.textContent = `🪙 ${u.coins}`;

  const cb = clawState();
  const board = clawNormBoard(cb?.board);
  const missStreak = cb?.missStreak || 0;
  const fullClears = cb?.fullClears || 0;

  const gridEl = document.getElementById("claw-grid");
  if (gridEl) {
    gridEl.innerHTML = board
      .map((filled, i) => {
        const base =
          "aspect-ratio:1;display:flex;align-items:center;justify-content:center;" +
          "font-size:2.2rem;border-radius:12px;background:var(--surface2);user-select:none";
        if (filled) {
          return `<div style="${base}">${CLAW_DOLLS[i]}</div>`;
        }
        const sel = clawTarget === i ? "outline:3px solid var(--coin);" : "";
        return `<div style="${base};${sel}filter:grayscale(1);opacity:0.28;cursor:pointer"
          onclick="clawAim(${i})">${CLAW_DOLLS[i]}</div>`;
      })
      .join("");
  }

  const gaugeEl = document.getElementById("claw-gauge");
  if (gaugeEl) {
    const left = Math.max(0, CLAW_PITY - missStreak);
    gaugeEl.textContent = left > 0 ? `🎯 확정까지 ${left}회` : "🎯 다음 확정!";
  }

  const statsEl = document.getElementById("claw-stats");
  if (statsEl) {
    const got = board.filter((x) => x).length;
    statsEl.textContent = `수집 ${got}/9 · 도감 완성 ${fullClears}회`;
  }

  const btn = document.getElementById("claw-play-btn");
  if (btn) {
    const canPlay = clawTarget !== null && !board[clawTarget] && u.coins >= CLAW_COST;
    btn.disabled = !canPlay || clawBusy;
    btn.textContent =
      clawTarget === null
        ? "칸을 골라 조준하세요"
        : u.coins < CLAW_COST
          ? "코인이 부족해요"
          : `🦾 집게 내리기 (${CLAW_COST}코인)`;
  }
}

// 집게가 내려갔다 올라오는 간단 연출
function clawAnimateGrab(target) {
  return new Promise((resolve) => {
    const cell = document.querySelector(`#claw-grid > :nth-child(${target + 1})`);
    if (cell && cell.animate) {
      cell.animate(
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-14px)" },
          { transform: "translateY(0)" },
        ],
        { duration: 600, easing: "ease-in-out" }
      );
    }
    setTimeout(resolve, 640);
  });
}

function clawShowResult(res) {
  if (res.fullHouse) {
    toast(`🎉 도감 완성! 잭팟 +${res.jackpot}코인!`, "success");
  } else if (res.success) {
    if (res.lineCoins > 0) toast(`🎯 인형 GET! 라인 완성 +${res.lineCoins}코인!`, "success");
    else toast("🧸 인형 GET!", "success");
  } else {
    toast("🥲 아깝다! 놓쳤어요", "error");
  }
}

// ============================
//  PLAY (Firebase Transaction)
// ============================
async function playClaw() {
  if (clawBusy) return;
  const target = clawTarget;
  if (target === null) return;
  const u = store.users[currentUser];
  if (!u) return;
  if (u.coins < CLAW_COST) {
    toast("코인이 부족해요", "error");
    return;
  }

  clawBusy = true;
  const btn = document.getElementById("claw-play-btn");
  if (btn) btn.disabled = true;

  await clawAnimateGrab(target);

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const tx = await window._runTransaction(userRef, (ud) => {
      if (ud === null) return;
      if ((ud.coins || 0) < CLAW_COST) return;

      const cb = ud.clawBingo;
      let board = clawNormBoard(cb && cb.board);
      let claimed = clawNormLines(cb && cb.claimedLines);
      let missStreak = (cb && cb.missStreak) || 0;
      let fullClears = (cb && cb.fullClears) || 0;

      if (board[target]) return; // 이미 채워진 칸 → abort

      ud.coins -= CLAW_COST;
      const forced = missStreak >= CLAW_PITY;
      const drawN = (ud.clawDrawCount || 0) + 1;
      ud.clawDrawCount = drawN;
      const roll = hashRoll(`${currentUser}:claw:${drawN}:${Date.now()}:${Math.random()}`);
      const success = forced || roll < CLAW_SUCCESS_RATE;

      const result = { success, target, lineCoins: 0, fullHouse: false, jackpot: 0 };

      if (success) {
        board[target] = 1;
        missStreak = 0;
        CLAW_LINES.forEach((ln, li) => {
          if (!claimed[li] && ln.every((idx) => board[idx])) {
            claimed[li] = true;
            result.lineCoins += CLAW_LINE_REWARD;
          }
        });
        ud.coins += result.lineCoins;

        if (board.every((x) => x)) {
          result.fullHouse = true;
          result.jackpot = CLAW_JACKPOT;
          ud.coins += CLAW_JACKPOT;
          fullClears += 1;
          board = Array(9).fill(0); // 보드 리셋
          claimed = Array(8).fill(false);
        }
      } else {
        missStreak += 1;
      }

      ud.clawBingo = { board, missStreak, claimedLines: claimed, fullClears, lastResult: result };
      return ud;
    });

    if (!tx.committed) throw new Error("코인 부족 또는 처리 실패");
    const res = tx.snapshot.val().clawBingo.lastResult;
    clawShowResult(res);
    if (res.success) clawTarget = null; // 성공 시 조준 해제(실패 시 같은 칸 재시도 편의)
  } catch (e) {
    toast(e.message || "처리 실패", "error");
  } finally {
    clawBusy = false;
    renderClaw();
  }
}
