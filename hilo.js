// ============================
//  HI-LO (하이로우) — 개인 스트릭 카드 게임
// ============================
// 카드 1~13(A~K)을 보고 다음 카드가 높을지 낮을지 예측.
// 맞히면 배당 누적, 틀리면 베팅 전액 손실, 같은 숫자는 무승부(재예측).
// 언제든 CASH OUT으로 누적 배당을 확정.
//
// 상태는 store/users/{uid}/hilo 에 저장되어 새로고침/멀티기기에도 유지된다.
// 베팅 코인은 시작 시 즉시 차감되므로 새로고침으로 손실을 회피할 수 없다.

const HILO_SUITS = ["♠", "♥", "♦", "♣"];
const HILO_HOUSE_EDGE = 0.95; // 공정 배당 대비 환원율 (5% 하우스 엣지)

let hiloBusy = false;

// ── 카드 표시 헬퍼 ──
function hiloRankLabel(r) {
  return r === 1 ? "A" : r === 11 ? "J" : r === 12 ? "Q" : r === 13 ? "K" : String(r);
}

function hiloRound2(n) {
  return Math.round(n * 100) / 100;
}

// 서버 검증된 카운터를 시드로 사용 — 클라이언트가 결과를 예측할 수 없게 한다.
// hashRoll은 slot.js에 정의된 전역 FNV-32 해시 ([0,1) 반환).
function hiloDrawCard(seed) {
  const rank = Math.min(13, 1 + Math.floor(hashRoll(seed) * 13));
  const suit = HILO_SUITS[Math.floor(hashRoll(seed + ":suit") * HILO_SUITS.length) % HILO_SUITS.length];
  return { rank, suit };
}

// 한 단계 배당 = 결정적 결과 기준 확률의 역수 × 하우스 엣지
// 무승부(같은 숫자)는 재예측 처리이므로 확률 계산에서 제외 → 분모는 항상 12.
function hiloStepMult(c, dir) {
  if (dir === "high") {
    if (c >= 13) return null; // 더 높은 카드 없음 → 선택 불가
    return hiloRound2((HILO_HOUSE_EDGE * 12) / (13 - c));
  }
  if (c <= 1) return null; // 더 낮은 카드 없음 → 선택 불가
  return hiloRound2((HILO_HOUSE_EDGE * 12) / (c - 1));
}

// ============================
//  RENDER
// ============================
function hiloCardHtml(rank, suit) {
  const base =
    "display:inline-flex;flex-direction:column;align-items:center;justify-content:center;" +
    "width:110px;height:150px;border-radius:14px;font-family:'Jua',sans-serif;" +
    "box-shadow:0 4px 14px rgba(0,0,0,0.3)";
  if (!rank) {
    return `<div style="${base};background:var(--surface2);color:var(--text-muted);font-size:3.5rem">?</div>`;
  }
  const red = suit === "♥" || suit === "♦";
  const color = red ? "#e63946" : "#1d1d1d";
  return `<div style="${base};background:#fff;color:${color}">
      <div style="font-size:3rem;line-height:1">${hiloRankLabel(rank)}</div>
      <div style="font-size:2rem">${suit}</div>
    </div>`;
}

function hiloStatusText(h) {
  if (!h) return "베팅하고 시작하세요!";
  switch (h.lastOutcome) {
    case "start":
      return `🃏 ${hiloRankLabel(h.current)} — 다음 카드를 예측하세요!`;
    case "win":
      return `✅ 적중! ${h.streak}연속 — 계속 갈까요, 멈출까요?`;
    case "push":
      return "🔄 같은 숫자! 무승부 — 다시 예측하세요.";
    case "lose":
      return `💥 빗나감! ${hiloRankLabel(h.current)} — 베팅을 잃었어요 😢`;
    case "cashout":
      return `💰 ×${(h.multiplier || 1).toFixed(2)}로 안전하게 챙겼어요!`;
    default:
      return "베팅하고 시작하세요!";
  }
}

function renderHilo() {
  const u = store.users[currentUser];
  if (!u) return;

  const coinEl = document.getElementById("hilo-coin");
  if (coinEl) coinEl.textContent = `🪙 ${u.coins}`;

  const h = u.hilo;
  const active = !!(h && h.active);

  const cardEl = document.getElementById("hilo-card");
  if (cardEl) cardEl.innerHTML = h && h.current ? hiloCardHtml(h.current, h.suit) : hiloCardHtml(null);

  const multEl = document.getElementById("hilo-mult");
  if (multEl) {
    if (active) {
      const pot = Math.floor(h.bet * h.multiplier);
      multEl.textContent = `×${h.multiplier.toFixed(2)} · 💰 ${pot}`;
    } else {
      multEl.textContent = "—";
    }
  }

  const statusEl = document.getElementById("hilo-status");
  if (statusEl) statusEl.textContent = hiloStatusText(h);

  const ctrlEl = document.getElementById("hilo-controls");
  if (!ctrlEl) return;

  if (active) {
    const c = h.current;
    const hi = hiloStepMult(c, "high");
    const lo = hiloStepMult(c, "low");
    const pot = Math.floor(h.bet * h.multiplier);
    ctrlEl.innerHTML = `
      <div style="display:flex;gap:0.5rem;margin-bottom:0.6rem">
        <button class="btn btn-accent" style="flex:1" ${hi === null ? "disabled" : ""}
          onclick="guessHilo('high')">⬆️ 높음${hi !== null ? ` ×${hi.toFixed(2)}` : " 불가"}</button>
        <button class="btn btn-accent" style="flex:1" ${lo === null ? "disabled" : ""}
          onclick="guessHilo('low')">⬇️ 낮음${lo !== null ? ` ×${lo.toFixed(2)}` : " 불가"}</button>
      </div>
      <button class="btn btn-secondary" style="width:100%" onclick="cashoutHilo()">
        💰 ${pot}코인 받고 멈추기
      </button>`;
  } else {
    const max = Math.max(1, u.coins);
    ctrlEl.innerHTML = `
      <div style="margin-bottom:0.8rem">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem">
          <span style="font-size:0.78rem;color:var(--text-muted)">베팅 코인</span>
          <span id="hilo-bet-label" style="font-family:'Jua',sans-serif;font-size:1.2rem;color:var(--coin)">🪙 1</span>
        </div>
        <input type="range" id="hilo-bet-slider" min="1" max="${max}" value="1"
          style="width:100%;accent-color:var(--coin)"
          oninput="document.getElementById('hilo-bet-label').textContent='🪙 '+this.value">
      </div>
      <button class="btn btn-accent" style="width:100%" id="hilo-start-btn"
        ${u.coins < 1 ? "disabled" : ""} onclick="startHilo()">🃏 시작하기</button>`;
  }
}

// ============================
//  START (Firebase Transaction)
// ============================
async function startHilo() {
  if (hiloBusy) return;
  const u = store.users[currentUser];
  if (!u || u.hilo?.active) return;

  const slider = document.getElementById("hilo-bet-slider");
  const bet = Math.max(1, parseInt(slider?.value) || 1);

  hiloBusy = true;
  const btn = document.getElementById("hilo-start-btn");
  if (btn) btn.disabled = true;

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const tx = await window._runTransaction(userRef, (ud) => {
      if (ud === null) return; // 유저 없음
      if (ud.hilo?.active) return; // 이미 진행 중 → abort
      if ((ud.coins || 0) < bet) return; // 코인 부족 → abort

      const drawCount = (ud.hiloDrawCount || 0) + 1;
      const card = hiloDrawCard(`${currentUser}:${drawCount}:${Date.now()}:${Math.random()}`);

      ud.coins = ud.coins - bet; // 베팅 즉시 차감
      ud.hiloDrawCount = drawCount;
      ud.hilo = {
        active: true,
        bet,
        multiplier: 1,
        current: card.rank,
        suit: card.suit,
        streak: 0,
        lastOutcome: "start",
      };
      return ud;
    });

    if (!tx.committed) throw new Error("코인이 부족하거나 이미 진행 중이에요.");
  } catch (e) {
    toast(e.message || "시작 실패", "error");
  } finally {
    hiloBusy = false;
    renderHilo();
  }
}

// ============================
//  GUESS (Firebase Transaction)
// ============================
async function guessHilo(dir) {
  if (hiloBusy) return;
  const u = store.users[currentUser];
  if (!u?.hilo?.active) return;

  hiloBusy = true;
  document.querySelectorAll("#hilo-controls button").forEach((b) => (b.disabled = true));

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const tx = await window._runTransaction(userRef, (ud) => {
      if (ud === null) return;
      const h = ud.hilo;
      if (!h || !h.active) return;

      const c = h.current;
      if (dir === "high" && c >= 13) return; // 불가능한 선택 → abort
      if (dir === "low" && c <= 1) return;

      const drawCount = (ud.hiloDrawCount || 0) + 1;
      const card = hiloDrawCard(`${currentUser}:${drawCount}:${Date.now()}:${Math.random()}`);
      ud.hiloDrawCount = drawCount;
      const next = card.rank;

      if (next === c) {
        // 무승부 → 재예측 (배당 유지, 카드 그대로)
        h.lastOutcome = "push";
        h.suit = card.suit;
      } else {
        const win = dir === "high" ? next > c : next < c;
        h.current = next;
        h.suit = card.suit;
        if (win) {
          const step = hiloStepMult(c, dir);
          h.multiplier = hiloRound2(h.multiplier * step);
          h.streak = (h.streak || 0) + 1;
          h.lastOutcome = "win";
        } else {
          h.active = false; // 베팅은 이미 차감됨 → 추가 처리 없음
          h.lastOutcome = "lose";
        }
      }
      ud.hilo = h;
      return ud;
    });

    if (!tx.committed) throw new Error("처리 실패");
    const committed = tx.snapshot.val().hilo;
    if (committed.lastOutcome === "win") toast(`✅ 적중! ×${committed.multiplier.toFixed(2)}`, "success");
    else if (committed.lastOutcome === "push") toast("🔄 같은 숫자, 무승부!", "");
    else if (committed.lastOutcome === "lose") toast("💥 빗나감! 베팅을 잃었어요", "error");
  } catch (e) {
    toast(e.message || "처리 실패", "error");
  } finally {
    hiloBusy = false;
    renderHilo();
  }
}

// ============================
//  CASH OUT (Firebase Transaction)
// ============================
async function cashoutHilo() {
  if (hiloBusy) return;
  const u = store.users[currentUser];
  if (!u?.hilo?.active) return;

  hiloBusy = true;
  document.querySelectorAll("#hilo-controls button").forEach((b) => (b.disabled = true));

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const tx = await window._runTransaction(userRef, (ud) => {
      if (ud === null) return;
      const h = ud.hilo;
      if (!h || !h.active) return;

      const payout = Math.floor(h.bet * h.multiplier);
      ud.coins = (ud.coins || 0) + payout;
      h.active = false;
      h.lastOutcome = "cashout";
      ud.hilo = h;
      return ud;
    });

    if (!tx.committed) throw new Error("정산 실패");
    const committed = tx.snapshot.val().hilo;
    const got = Math.floor(committed.bet * committed.multiplier);
    toast(`💰 ${got}코인 획득! (×${committed.multiplier.toFixed(2)})`, "success");
  } catch (e) {
    toast(e.message || "정산 실패", "error");
  } finally {
    hiloBusy = false;
    renderHilo();
  }
}
