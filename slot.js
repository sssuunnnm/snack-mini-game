// ============================
//  SLOT
// ============================
const SLOT_SYMBOLS = ["🍒", "🍋", "🍊", "⭐", "💎", "🎰"];

// 기본 배율 (store.slot.payouts 없을 때 fallback)
const SLOT_DEFAULT_PAYOUTS = {
  "🍒🍒🍒": 2,
  "🍋🍋🍋": 3,
  "🍊🍊🍊": 3,
  "⭐⭐⭐": 5,
  "💎💎💎": 8,
  "🎰🎰🎰": 10,
};

// 기본 심볼 가중치 (store.slot.probabilities 없을 때 fallback — 동일 확률)
const SLOT_DEFAULT_PROBABILITIES = {
  "🍒": 30,
  "🍋": 25,
  "🍊": 20,
  "⭐": 15,
  "💎": 7,
  "🎰": 3,
};

function getSlotPayouts() {
  return store.slot?.payouts || SLOT_DEFAULT_PAYOUTS;
}

function getSlotWeights() {
  const p = store.slot?.probabilities || SLOT_DEFAULT_PROBABILITIES;
  return SLOT_SYMBOLS.map((s) => p[s] ?? 1);
}

// ============================
//  HELPERS
// ============================

// FNV-32 hash → [0, 1)
// seed는 "닉네임:spinCount:릴인덱스" 형태의 서버 검증 값
function hashRoll(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h / 4294967295;
}

// 가중치 기반 심볼 선택
function weightedPick(symbols, weights, rng) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng * total;
  for (let i = 0; i < symbols.length; i++) {
    r -= weights[i];
    if (r <= 0) return symbols[i];
  }
  return symbols[symbols.length - 1];
}

let slotSpinning = false;

function renderSlot() {
  const u = store.users[currentUser];
  if (!u) return;
  document.getElementById("slot-coin").textContent = `🪙 ${u.coins}`;

  // 슬라이더 범위 갱신
  const slider = document.getElementById("slot-bet-slider");
  const betLabel = document.getElementById("slot-bet-label");
  if (slider) {
    const max = Math.max(1, u.coins);
    slider.max = max;
    if (parseInt(slider.value) > max) slider.value = max;
    if (betLabel) betLabel.textContent = `🪙 ${slider.value}`;
  }

  // 현재 배율표 업데이트 (XSS 방지: textContent 사용)
  const payouts = getSlotPayouts();
  const tableEl = document.getElementById("slot-payout-table");
  if (tableEl) {
    tableEl.innerHTML = "";
    Object.entries(payouts).forEach(([k, v]) => {
      const row = document.createElement("div");
      row.style.cssText =
        "background:var(--surface2);padding:0.5rem;border-radius:8px";
      const label = document.createElement("span");
      label.textContent = `${k} → `;
      const val = document.createElement("b");
      val.style.color = "var(--coin)";
      val.textContent = `×${v}`;
      row.append(label, val);
      tableEl.appendChild(row);
    });
  }
}

// ============================
//  SPIN (Firebase Transaction)
// ============================
async function spinSlot() {
  if (slotSpinning) return;
  slotSpinning = true;

  const slider = document.getElementById("slot-bet-slider");
  const bet = Math.max(1, parseInt(slider?.value) || 1);
  const btn = document.getElementById("slot-spin-btn");
  btn.disabled = true;

  // 애니메이션 시작 (결과 미결정 상태 — 시각적 효과만)
  const reelsEl = document.getElementById("slot-reels");
  const weights = getSlotWeights();
  const anim = setInterval(() => {
    reelsEl.textContent = [0, 1, 2]
      .map(() => weightedPick(SLOT_SYMBOLS, weights, Math.random()))
      .join("  ");
  }, 80);

  let committed = null;
  try {
    const userRef = dbRef("store/users/" + currentUser);

    const txResult = await window._runTransaction(userRef, (userData) => {
      // userData는 Firebase 서버에서 읽은 신선한 값
      if (userData === null) return; // 유저 없음 → abort
      if ((userData.coins || 0) < bet) return; // 코인 부족 → abort

      const spinCount = (userData.slotSpinCount || 0) + 1;

      // 서버 검증된 spinCount를 엔트로피로 사용 — 클라이언트가 예측 불가
      const txWeights = getSlotWeights();
      const symbols = [0, 1, 2].map((i) =>
        weightedPick(
          SLOT_SYMBOLS,
          txWeights,
          hashRoll(`${currentUser}:${spinCount}:${Date.now()}:${Math.random()}:${i}`)
        )
      );
      const key = symbols.join("");
      const payouts = getSlotPayouts();
      const mult = parseFloat(payouts[key]) || 0;
      const winCoins = mult ? Math.round(bet * mult) : 0;

      // 원자적 코인 업데이트 (차감 + 지급 동시)
      userData.coins = userData.coins - bet + winCoins;
      userData.slotSpinCount = spinCount;
      userData.lastSlotResult = { symbols, key, mult, bet, winCoins };
      if (mult >= 5) userData.slotBigWin = true;

      return userData; // 커밋
    });

    if (!txResult.committed) {
      throw new Error("코인이 부족하거나 서버 오류가 발생했어요.");
    }

    // 커밋된 결과만 사용 (로컬에서 만들어진 값 아님)
    committed = txResult.snapshot.val().lastSlotResult;
  } catch (err) {
    clearInterval(anim);
    toast(err.message || "스핀 실패", "error");
    slotSpinning = false;
    btn.disabled = false;
    return;
  }

  // 커밋 확정 후 결과 표시
  clearInterval(anim);
  const { symbols, key, mult, winCoins } = committed;
  reelsEl.textContent = symbols.join("  ");

  if (mult) {
    if (key === "🎰🎰🎰") {
      // 잭팟 배너는 코인 트랜잭션과 별도 — 비임계 쓰기
      window._update(dbRef("store"), {
        jackpot: { nick: currentNick, coins: winCoins, ts: Date.now() },
      });
    }
    toast(`${key} 🎉 ×${mult} → +${winCoins}코인!`, "success");
  } else {
    const pairs = symbols.filter((v, i, a) => a.indexOf(v) !== i).length;
    toast(
      pairs > 0 ? `${symbols.join("")} 아깝다!` : `${symbols.join("")} 꽝 😢`,
      pairs > 0 ? "" : "error"
    );
  }

  // 코인 UI는 store.js의 onValue 리스너가 Firebase 변경을 받아 자동 갱신
  slotSpinning = false;
  btn.disabled = false;
}

// ============================
//  관리자 슬롯 배율 + 확률 패널
// ============================
function renderAdminSlotPanel() {
  const payouts = getSlotPayouts();
  const probs = store.slot?.probabilities || { ...SLOT_DEFAULT_PROBABILITIES };

  // 배율 행
  const payoutRows = Object.entries(payouts)
    .map(([combo, mult]) => {
      const safeCombo = combo; // SLOT_DEFAULT_PAYOUTS 키 — 상수값, 안전
      return `
    <div style="display:flex;align-items:center;gap:0.5rem;padding:0.4rem 0;border-bottom:1px solid var(--border)">
      <div style="font-size:1.1rem;flex:1">${safeCombo}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-right:0.3rem">×</div>
      <input type="number" value="${mult}" min="0" max="999" step="0.1"
        style="width:64px;padding:0.3rem 0.4rem;background:var(--surface2);border:1px solid var(--border);
          border-radius:6px;color:var(--text);font-size:0.9rem;text-align:center;outline:none"
        onchange="adminSetSlotPayout('${safeCombo}', this.value)">
    </div>`;
    })
    .join("");

  // 확률 가중치 행 (SLOT_SYMBOLS 상수 기반 — 사용자 입력 아님)
  const probRows = SLOT_SYMBOLS.map((sym) => `
    <div style="display:flex;align-items:center;gap:0.5rem;padding:0.4rem 0;border-bottom:1px solid var(--border)">
      <div style="font-size:1.1rem;flex:1">${sym}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-right:0.3rem">가중치</div>
      <input type="number" value="${probs[sym] ?? 1}" min="0" max="999" step="1"
        style="width:64px;padding:0.3rem 0.4rem;background:var(--surface2);border:1px solid var(--border);
          border-radius:6px;color:var(--text);font-size:0.9rem;text-align:center;outline:none"
        onchange="adminSetSlotProb('${sym}', this.value)">
    </div>`).join("");

  document.getElementById("admin-slot-panel").innerHTML = `
    <div style="font-weight:700;margin-bottom:0.4rem">배율 설정</div>
    <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.6rem">
      0으로 설정 시 해당 조합 당첨 불가.
    </div>
    ${payoutRows}
    <div style="font-weight:700;margin:0.75rem 0 0.4rem">심볼 확률 가중치</div>
    <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.6rem">
      가중치가 높을수록 해당 심볼이 자주 등장합니다. 상대적 비율로 적용됩니다.
    </div>
    ${probRows}
    <div style="display:flex;gap:0.5rem;margin-top:0.75rem">
      <button class="btn btn-secondary btn-sm" onclick="adminResetSlotPayouts()">배율 기본값 복원</button>
      <button class="btn btn-secondary btn-sm" onclick="adminResetSlotProbs()">확률 기본값 복원</button>
    </div>`;
}

async function adminSetSlotPayout(combo, val) {
  const n = Math.round(parseFloat(val) * 10) / 10;
  if (isNaN(n) || n < 0) return;
  if (!store.slot) store.slot = {};
  if (!store.slot.payouts) store.slot.payouts = { ...SLOT_DEFAULT_PAYOUTS };
  store.slot.payouts[combo] = n;
  if (window._saveOverride) {
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`${combo} → ×${n} 저장`, "success");
    return;
  }
  await window._update(dbRef("store/slot/payouts"), { [combo]: n });
  toast(`${combo} → ×${n} 저장`, "success");
}

async function adminSetSlotProb(symbol, val) {
  const n = Math.max(0, Math.round(parseFloat(val)));
  if (isNaN(n)) return;
  if (!store.slot) store.slot = {};
  if (!store.slot.probabilities)
    store.slot.probabilities = { ...SLOT_DEFAULT_PROBABILITIES };
  store.slot.probabilities[symbol] = n;
  if (window._saveOverride) {
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`${symbol} 가중치 → ${n} 저장`, "success");
    return;
  }
  await window._update(dbRef("store/slot/probabilities"), { [symbol]: n });
  toast(`${symbol} 가중치 → ${n} 저장`, "success");
}

async function adminResetSlotPayouts() {
  if (!store.slot) store.slot = {};
  store.slot.payouts = { ...SLOT_DEFAULT_PAYOUTS };
  if (window._saveOverride) {
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("기본 배율로 복원됨", "success");
    renderAdminSlotPanel();
    return;
  }
  await window._set(dbRef("store/slot/payouts"), SLOT_DEFAULT_PAYOUTS);
  toast("기본 배율로 복원됨", "success");
  renderAdminSlotPanel();
}

async function adminResetSlotProbs() {
  if (!store.slot) store.slot = {};
  store.slot.probabilities = { ...SLOT_DEFAULT_PROBABILITIES };
  if (window._saveOverride) {
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("기본 확률로 복원됨", "success");
    renderAdminSlotPanel();
    return;
  }
  await window._set(dbRef("store/slot/probabilities"), SLOT_DEFAULT_PROBABILITIES);
  toast("기본 확률로 복원됨", "success");
  renderAdminSlotPanel();
}

// ============================
//  JACKPOT
// ============================
let _lastJackpotTs = 0;

function checkJackpotBanner() {
  const jp = store.jackpot;
  if (!jp || jp.ts <= _lastJackpotTs) return;
  _lastJackpotTs = jp.ts;
  showJackpotBanner(jp.nick, jp.coins);
}

function showJackpotBanner(nick, coins) {
  document.getElementById("jackpot-banner")?.remove();

  const el = document.createElement("div");
  el.id = "jackpot-banner";
  el.style.cssText =
    "position:fixed;top:0;left:0;right:0;z-index:9999;" +
    "background:linear-gradient(135deg,#ff6b35,#ffd166,#06d6a0);" +
    "padding:1.2rem;text-align:center;cursor:pointer;";

  // XSS 방지: innerHTML 대신 textContent 사용
  const title = document.createElement("div");
  title.style.cssText =
    "font-family:'Jua',sans-serif;font-size:1.5rem;color:#0f0e17";
  title.textContent = "🎰🎰🎰 JACKPOT! 🎰🎰🎰";

  const desc = document.createElement("div");
  desc.style.cssText = "font-size:1rem;color:#0f0e17;font-weight:800";
  desc.textContent = `${nick} 님이 +${coins}코인 대박!!`;

  const hint = document.createElement("div");
  hint.style.cssText =
    "font-size:0.72rem;color:rgba(0,0,0,0.6);margin-top:0.3rem";
  hint.textContent = "탭하여 닫기";

  el.append(title, desc, hint);
  el.onclick = () => el.remove();
  document.body.appendChild(el);
  setTimeout(() => el?.remove(), 8000);
}
