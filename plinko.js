// ============================
//  PLINKO
// ============================
// 공을 떨어뜨려 핀에 튕기며 내려와 바닥 슬롯에 안착하는 직관적 도박 게임.
// 8행 핀 → 9개 슬롯. 가운데일수록 낮은 배율, 양끝일수록 대박.
// 슬롯과 동일하게 결과는 Firebase 트랜잭션 안에서 서버 검증된 dropCount로 결정.

const PLINKO_ROWS = 8; // 핀 행 수 → 슬롯은 ROWS+1개
const PLINKO_SLOTS = PLINKO_ROWS + 1; // 9

// 기본 배율 (store.plinko.payouts 없을 때 fallback) — 9개, 좌우 대칭
// 이항분포 기준 기대 환수율 약 94%
const PLINKO_DEFAULT_PAYOUTS = [10, 3, 1.4, 0.6, 0.4, 0.6, 1.4, 3, 10];

function getPlinkoPayouts() {
  const p = store.plinko?.payouts;
  if (Array.isArray(p) && p.length === PLINKO_SLOTS) return p;
  return PLINKO_DEFAULT_PAYOUTS;
}

// 배율별 색상 (값이 클수록 뜨겁게)
function plinkoSlotColor(mult) {
  if (mult >= 5) return "#ff4d4d";
  if (mult >= 2) return "#ff9f1c";
  if (mult >= 1) return "#ffd166";
  return "#4a4e69";
}

// FNV-32 hash → [0,1) — slot.js와 동일한 방식
function plinkoHash(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h / 4294967295;
}

let plinkoDropping = false;

// ============================
//  RENDER
// ============================
function renderPlinko() {
  const u = store.users[currentUser];
  if (!u) return;
  document.getElementById("plinko-coin").textContent = `🪙 ${u.coins}`;

  // 베팅 슬라이더
  const slider = document.getElementById("plinko-bet-slider");
  const betLabel = document.getElementById("plinko-bet-label");
  if (slider) {
    const max = Math.max(1, u.coins);
    slider.max = max;
    if (parseInt(slider.value) > max) slider.value = max;
    if (betLabel) betLabel.textContent = `🪙 ${slider.value}`;
  }

  renderPlinkoBoard();
  renderPlinkoSlots(-1);
}

// 핀 보드 (장식용 — 행마다 핀 점 표시)
function renderPlinkoBoard() {
  const board = document.getElementById("plinko-pins");
  if (!board || board.dataset.built === "1") return;
  board.innerHTML = "";
  for (let r = 0; r < PLINKO_ROWS; r++) {
    const row = document.createElement("div");
    row.style.cssText =
      "display:flex;justify-content:center;margin:0.45rem 0";
    const pins = r + 2; // 행마다 핀 개수 증가 (2 ~ 9)
    for (let i = 0; i < pins; i++) {
      const pin = document.createElement("span");
      pin.style.cssText =
        "width:8px;height:8px;border-radius:50%;background:var(--text-muted);" +
        "opacity:0.55;margin:0 0.55rem;display:inline-block";
      row.appendChild(pin);
    }
    board.appendChild(row);
  }
  board.dataset.built = "1";
}

// 바닥 슬롯 배율 표시 (highlight: 당첨 슬롯 인덱스, -1이면 없음)
function renderPlinkoSlots(highlight) {
  const el = document.getElementById("plinko-slots");
  if (!el) return;
  const payouts = getPlinkoPayouts();
  el.innerHTML = "";
  payouts.forEach((mult, i) => {
    const cell = document.createElement("div");
    const isHit = i === highlight;
    cell.style.cssText =
      "flex:1;text-align:center;padding:0.4rem 0;border-radius:6px;" +
      "font-family:'Jua',sans-serif;font-size:0.82rem;color:#0f0e17;" +
      "background:" + plinkoSlotColor(mult) + ";" +
      "transition:transform 0.15s;" +
      (isHit ? "transform:translateY(-6px) scale(1.12);box-shadow:0 0 12px " + plinkoSlotColor(mult) + ";" : "");
    cell.textContent = "×" + mult;
    el.appendChild(cell);
  });
}

// ============================
//  DROP (Firebase Transaction)
// ============================
async function dropPlinko() {
  if (plinkoDropping) return;
  plinkoDropping = true;

  const slider = document.getElementById("plinko-bet-slider");
  const bet = Math.max(1, parseInt(slider?.value) || 1);
  const btn = document.getElementById("plinko-drop-btn");
  btn.disabled = true;

  let committed = null;
  try {
    const userRef = dbRef("store/users/" + currentUser);
    const payouts = getPlinkoPayouts();

    const txResult = await window._runTransaction(userRef, (userData) => {
      if (userData === null) return; // 유저 없음 → abort
      if ((userData.coins || 0) < bet) return; // 코인 부족 → abort

      const dropCount = (userData.plinkoDropCount || 0) + 1;

      // 서버 검증된 dropCount를 엔트로피로 사용 — 클라이언트 예측 불가
      const path = []; // 각 행에서 R(true)/L(false)
      let rights = 0;
      const dropSeed = `${currentUser}:${dropCount}:${Date.now()}`;
      for (let r = 0; r < PLINKO_ROWS; r++) {
        // 행 인덱스를 시드 앞에 둬야 FNV avalanche로 각 행이 독립적으로 결정됨.
        // 뒤에 두면 행마다 해시값이 거의 같아져 항상 양끝(×10)으로만 떨어짐.
        const roll = plinkoHash(`${r}:${dropSeed}`);
        const goRight = roll >= 0.5;
        path.push(goRight);
        if (goRight) rights++;
      }
      const slotIndex = rights; // 0..PLINKO_ROWS
      const mult = parseFloat(payouts[slotIndex]) || 0;
      const winCoins = Math.round(bet * mult);

      userData.coins = userData.coins - bet + winCoins;
      userData.plinkoDropCount = dropCount;
      userData.lastPlinkoResult = { path, slotIndex, mult, bet, winCoins };

      return userData; // 커밋
    });

    if (!txResult.committed) {
      throw new Error("코인이 부족하거나 서버 오류가 발생했어요.");
    }
    committed = txResult.snapshot.val().lastPlinkoResult;
  } catch (err) {
    toast(err.message || "드롭 실패", "error");
    plinkoDropping = false;
    btn.disabled = false;
    return;
  }

  // 커밋 확정 후 공 애니메이션 → 결과 표시
  await animatePlinkoBall(committed.path, committed.slotIndex);

  const { mult, winCoins, slotIndex } = committed;
  renderPlinkoSlots(slotIndex);
  if (mult >= 2) {
    toast(`×${mult} 🎉 +${winCoins}코인!`, "success");
  } else if (mult >= 1) {
    toast(`×${mult} → +${winCoins}코인`, "");
  } else {
    toast(`×${mult} 아쉽다… +${winCoins}코인`, "error");
  }

  plinkoDropping = false;
  btn.disabled = false;
}

// 공이 path를 따라 내려가는 애니메이션. slotIndex 중앙에 정확히 안착.
function animatePlinkoBall(path, slotIndex) {
  return new Promise((resolve) => {
    const area = document.getElementById("plinko-board");
    const ball = document.getElementById("plinko-ball");
    if (!area || !ball) return resolve();

    const center = PLINKO_ROWS / 2; // 4
    const laneToPct = (lane) => ((lane + 0.5) * 100) / PLINKO_SLOTS;

    // 시작: 중앙 상단
    ball.style.opacity = "1";
    ball.style.transition = "none";
    ball.style.left = laneToPct(center) + "%";
    ball.style.top = "0%";
    // 강제 리플로우로 시작 위치 반영
    void ball.offsetWidth;

    let rights = 0,
      lefts = 0,
      step = 0;
    const totalSteps = path.length;
    const stepMs = 130;

    const tick = () => {
      if (step >= totalSteps) {
        // 최종 슬롯 바닥에 안착
        ball.style.transition = `top ${stepMs}ms ease-in, left ${stepMs}ms ease-in`;
        ball.style.top = "100%";
        ball.style.left = laneToPct(slotIndex) + "%";
        setTimeout(() => {
          ball.style.opacity = "0";
          resolve();
        }, stepMs + 120);
        return;
      }
      if (path[step]) rights++;
      else lefts++;
      const lane = center + 0.5 * (rights - lefts);
      const yPct = ((step + 1) / (totalSteps + 1)) * 100;
      ball.style.transition = `top ${stepMs}ms ease-in, left ${stepMs}ms ease-out`;
      ball.style.top = yPct + "%";
      ball.style.left = laneToPct(lane) + "%";
      step++;
      setTimeout(tick, stepMs);
    };
    setTimeout(tick, 40);
  });
}

// ============================
//  관리자 배율 패널
// ============================
function renderAdminPlinkoPanel() {
  const el = document.getElementById("admin-plinko-panel");
  if (!el) return;
  const payouts = getPlinkoPayouts();

  const rows = payouts
    .map((mult, i) => {
      const label =
        i === Math.floor(PLINKO_SLOTS / 2)
          ? "가운데"
          : i < PLINKO_SLOTS / 2
          ? `왼쪽 ${Math.floor(PLINKO_SLOTS / 2) - i}칸`
          : `오른쪽 ${i - Math.floor(PLINKO_SLOTS / 2)}칸`;
      return `
    <div style="display:flex;align-items:center;gap:0.5rem;padding:0.4rem 0;border-bottom:1px solid var(--border)">
      <div style="flex:1;font-size:0.85rem">슬롯 ${i + 1} <span style="color:var(--text-muted);font-size:0.72rem">(${label})</span></div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-right:0.3rem">×</div>
      <input type="number" value="${mult}" min="0" max="999" step="0.1"
        style="width:64px;padding:0.3rem 0.4rem;background:var(--surface2);border:1px solid var(--border);
          border-radius:6px;color:var(--text);font-size:0.9rem;text-align:center;outline:none"
        onchange="adminSetPlinkoPayout(${i}, this.value)">
    </div>`;
    })
    .join("");

  el.innerHTML = `
    <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.6rem">
      가운데일수록 자주 떨어지고, 양끝일수록 드물게 떨어집니다. 0으로 설정 시 꽝.
    </div>
    ${rows}
    <div style="display:flex;gap:0.5rem;margin-top:0.75rem">
      <button class="btn btn-secondary btn-sm" onclick="adminResetPlinkoPayouts()">기본 배율 복원</button>
    </div>`;
}

async function adminSetPlinkoPayout(idx, val) {
  const n = Math.round(parseFloat(val) * 10) / 10;
  if (isNaN(n) || n < 0) return;
  const payouts = [...getPlinkoPayouts()];
  payouts[idx] = n;
  if (!store.plinko) store.plinko = {};
  store.plinko.payouts = payouts;
  if (window._saveOverride) {
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`슬롯 ${idx + 1} → ×${n} 저장`, "success");
    return;
  }
  await window._set(dbRef("store/plinko/payouts"), payouts);
  toast(`슬롯 ${idx + 1} → ×${n} 저장`, "success");
}

async function adminResetPlinkoPayouts() {
  if (!store.plinko) store.plinko = {};
  store.plinko.payouts = [...PLINKO_DEFAULT_PAYOUTS];
  if (window._saveOverride) {
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("기본 배율로 복원됨", "success");
    renderAdminPlinkoPanel();
    return;
  }
  await window._set(dbRef("store/plinko/payouts"), PLINKO_DEFAULT_PAYOUTS);
  toast("기본 배율로 복원됨", "success");
  renderAdminPlinkoPanel();
}
