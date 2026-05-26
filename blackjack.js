// ============================
//  BLACKJACK (블랙잭 / 21) — 미니멀
// ============================
// 히트 / 스탠드 / 더블다운 지원. 블랙잭(내추럴) 3:2 배당, 딜러는 17 이상에서
// 스탠드(S17, 소프트 17 포함). 스플릿·서렌더·인슈어런스는 미구현(추후 확장).
//
// 상태는 store/users/{uid}/blackjack 에 저장. 베팅은 딜 시점에 즉시 차감.
// 공정성: 딜러 홀카드는 플레이 중 저장하지 않고 스탠드/버스트 시점에 뽑는다
// (DB를 읽어 홀카드를 미리 엿보는 것을 차단). 무한 덱(각 카드 균등 독립) 모델.
//
// 카드 표시/그리기 헬퍼(hiloRankLabel, hiloDrawCard)는 hilo.js의 전역을 재사용.

let bjBusy = false;

// ── 손패 합계 (A는 1 또는 11, 버스트 안 나게 자동) ──
function bjHandValue(cards) {
  let sum = 0;
  let aces = 0;
  for (const c of cards || []) {
    if (c.rank === 1) {
      aces++;
      sum += 11;
    } else {
      sum += Math.min(10, c.rank); // J·Q·K(11~13) → 10
    }
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return sum;
}

function bjIsBlackjack(cards) {
  return cards && cards.length === 2 && bjHandValue(cards) === 21;
}

// 트랜잭션 내부에서 서버 검증 카운터로 카드 1장 뽑기
function bjDrawInto(ud) {
  const n = (ud.bjDrawCount || 0) + 1;
  ud.bjDrawCount = n;
  return hiloDrawCard(`${currentUser}:bj:${n}:${Date.now()}:${Math.random()}`);
}

// 딜러 플레이(홀카드 공개 + 17 이상까지 히트) 후 승패 정산. ud/h를 직접 변경.
function bjResolveDealer(ud, h) {
  while (bjHandValue(h.dealer) < 17) {
    h.dealer.push(bjDrawInto(ud));
  }
  const pv = bjHandValue(h.player);
  const dv = bjHandValue(h.dealer);
  let outcome;
  let payout = 0;
  if (pv > 21) {
    outcome = "bust";
  } else if (dv > 21) {
    outcome = "dealer_bust";
    payout = h.bet * 2;
  } else if (pv > dv) {
    outcome = "win";
    payout = h.bet * 2;
  } else if (pv < dv) {
    outcome = "lose";
  } else {
    outcome = "push";
    payout = h.bet;
  }
  ud.coins = (ud.coins || 0) + payout;
  h.active = false;
  h.phase = "done";
  h.lastOutcome = outcome;
  h.lastPayout = payout;
}

// ============================
//  RENDER
// ============================
function bjCardHtml(rank, suit) {
  const base =
    "display:inline-flex;flex-direction:column;align-items:center;justify-content:center;" +
    "width:64px;height:88px;border-radius:10px;font-family:'Jua',sans-serif;" +
    "box-shadow:0 3px 10px rgba(0,0,0,0.3)";
  if (!rank) {
    return `<div style="${base};background:linear-gradient(135deg,#6d28d9,#4c1d95);color:#fff;font-size:1.8rem">?</div>`;
  }
  const red = suit === "♥" || suit === "♦";
  const color = red ? "#e63946" : "#1d1d1d";
  return `<div style="${base};background:#fff;color:${color}">
      <div style="font-size:1.7rem;line-height:1">${hiloRankLabel(rank)}</div>
      <div style="font-size:1.1rem">${suit}</div>
    </div>`;
}

function bjCardsRow(cards, hideHole) {
  let html = (cards || []).map((c) => bjCardHtml(c.rank, c.suit)).join("");
  if (hideHole) html += bjCardHtml(null); // 홀카드 자리(뒷면)
  return `<div style="display:flex;gap:0.4rem;justify-content:center;flex-wrap:wrap">${html}</div>`;
}

function bjStatusText(h) {
  if (!h) return "베팅하고 딜을 받으세요!";
  switch (h.lastOutcome) {
    case "deal":
      return "히트할까요, 스탠드할까요?";
    case "hit":
      return "한 장 더 받을까요, 멈출까요?";
    case "player_blackjack":
      return "🎉 블랙잭! 3:2 배당 획득!";
    case "dealer_bust":
      return "💥 딜러 버스트 — 승리!";
    case "win":
      return "✅ 승리!";
    case "lose":
      return "😢 패배";
    case "push":
      return "🤝 무승부 (베팅 반환)";
    case "bust":
      return "💥 버스트 — 21 초과로 패배";
    default:
      return "베팅하고 딜을 받으세요!";
  }
}

function renderBlackjack() {
  const u = store.users[currentUser];
  if (!u) return;

  const coinEl = document.getElementById("bj-coin");
  if (coinEl) coinEl.textContent = `🪙 ${u.coins}`;

  const h = u.blackjack;
  const active = !!(h && h.active);

  const dealerEl = document.getElementById("bj-dealer");
  const playerEl = document.getElementById("bj-player");
  const statusEl = document.getElementById("bj-status");
  const ctrlEl = document.getElementById("bj-controls");

  if (h && h.player) {
    if (dealerEl) {
      const dval = bjHandValue(h.dealer || []);
      const label = active ? `딜러 (${dval} + ?)` : `딜러 (${dval})`;
      dealerEl.innerHTML = `<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.3rem">${label}</div>${bjCardsRow(h.dealer, active)}`;
    }
    if (playerEl) {
      const pval = bjHandValue(h.player);
      playerEl.innerHTML = `<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.3rem">내 패 (${pval})${h.doubled ? " · 더블" : ""}</div>${bjCardsRow(h.player, false)}`;
    }
  } else {
    if (dealerEl) dealerEl.innerHTML = "";
    if (playerEl) playerEl.innerHTML = "";
  }

  if (statusEl) statusEl.textContent = bjStatusText(h);

  if (!ctrlEl) return;
  if (active) {
    const canDouble = h.player.length === 2 && u.coins >= h.bet;
    ctrlEl.innerHTML = `
      <div style="display:flex;gap:0.5rem">
        <button class="btn btn-accent" style="flex:1" onclick="bjHit()">🂠 히트</button>
        <button class="btn btn-secondary" style="flex:1" onclick="bjStand()">✋ 스탠드</button>
        <button class="btn btn-accent" style="flex:1" ${canDouble ? "" : "disabled"} onclick="bjDouble()">✖️2 더블</button>
      </div>`;
  } else {
    const max = Math.max(1, u.coins);
    ctrlEl.innerHTML = `
      <div style="margin-bottom:0.8rem">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem">
          <span style="font-size:0.78rem;color:var(--text-muted)">베팅 코인</span>
          <span id="bj-bet-label" style="font-family:'Jua',sans-serif;font-size:1.2rem;color:var(--coin)">🪙 1</span>
        </div>
        <input type="range" id="bj-bet-slider" min="1" max="${max}" value="1"
          style="width:100%;accent-color:var(--coin)"
          oninput="document.getElementById('bj-bet-label').textContent='🪙 '+this.value">
      </div>
      <button class="btn btn-accent" style="width:100%" id="bj-deal-btn"
        ${u.coins < 1 ? "disabled" : ""} onclick="dealBlackjack()">♠️ 딜 (시작)</button>`;
  }
}

function bjResultToast(h) {
  switch (h.lastOutcome) {
    case "player_blackjack":
      toast(`🎉 블랙잭! +${h.lastPayout}코인 (3:2)`, "success");
      break;
    case "dealer_bust":
    case "win":
      toast(`✅ 승리! +${h.lastPayout}코인`, "success");
      break;
    case "push":
      toast("🤝 무승부, 베팅 반환", "");
      break;
    case "bust":
      toast("💥 버스트! 패배", "error");
      break;
    case "lose":
      toast("😢 패배", "error");
      break;
  }
}

// ============================
//  DEAL (Firebase Transaction)
// ============================
async function dealBlackjack() {
  if (bjBusy) return;
  const u = store.users[currentUser];
  if (!u || u.blackjack?.active) return;

  const slider = document.getElementById("bj-bet-slider");
  const bet = Math.max(1, parseInt(slider?.value) || 1);

  bjBusy = true;
  const btn = document.getElementById("bj-deal-btn");
  if (btn) btn.disabled = true;

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const tx = await window._runTransaction(userRef, (ud) => {
      if (ud === null) return;
      if (ud.blackjack?.active) return;
      if ((ud.coins || 0) < bet) return;

      ud.coins = ud.coins - bet; // 베팅 즉시 차감
      const player = [bjDrawInto(ud), bjDrawInto(ud)];
      const dealer = [bjDrawInto(ud)]; // 업카드만 (홀카드는 정산 시 뽑음)
      const h = {
        active: true,
        phase: "player",
        bet,
        doubled: false,
        player,
        dealer,
        lastOutcome: "deal",
        lastPayout: 0,
      };

      if (bjIsBlackjack(player)) {
        // 플레이어 내추럴 → 딜러 BJ 여부 확인 위해 홀카드 공개
        h.dealer.push(bjDrawInto(ud));
        h.active = false;
        h.phase = "done";
        if (bjIsBlackjack(h.dealer)) {
          h.lastOutcome = "push";
          h.lastPayout = bet;
          ud.coins += bet; // 반환
        } else {
          h.lastOutcome = "player_blackjack";
          h.lastPayout = Math.floor(bet * 2.5); // 스테이크 + 3:2
          ud.coins += h.lastPayout;
        }
      }

      ud.blackjack = h;
      return ud;
    });

    if (!tx.committed) throw new Error("코인이 부족하거나 이미 진행 중이에요.");
    const h = tx.snapshot.val().blackjack;
    if (h.phase === "done") bjResultToast(h);
  } catch (e) {
    toast(e.message || "딜 실패", "error");
  } finally {
    bjBusy = false;
    renderBlackjack();
  }
}

// ============================
//  HIT
// ============================
async function bjHit() {
  if (bjBusy) return;
  const u = store.users[currentUser];
  if (!u?.blackjack?.active) return;

  bjBusy = true;
  document.querySelectorAll("#bj-controls button").forEach((b) => (b.disabled = true));

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const tx = await window._runTransaction(userRef, (ud) => {
      if (ud === null) return;
      const h = ud.blackjack;
      if (!h || !h.active || h.phase !== "player") return;

      h.player.push(bjDrawInto(ud));
      const pv = bjHandValue(h.player);
      if (pv > 21) {
        h.active = false;
        h.phase = "done";
        h.lastOutcome = "bust";
        h.lastPayout = 0;
      } else if (pv === 21) {
        bjResolveDealer(ud, h); // 21이면 자동 진행
      } else {
        h.lastOutcome = "hit";
      }
      ud.blackjack = h;
      return ud;
    });

    if (!tx.committed) throw new Error("처리 실패");
    const h = tx.snapshot.val().blackjack;
    if (h.phase === "done") bjResultToast(h);
  } catch (e) {
    toast(e.message || "처리 실패", "error");
  } finally {
    bjBusy = false;
    renderBlackjack();
  }
}

// ============================
//  STAND
// ============================
async function bjStand() {
  if (bjBusy) return;
  const u = store.users[currentUser];
  if (!u?.blackjack?.active) return;

  bjBusy = true;
  document.querySelectorAll("#bj-controls button").forEach((b) => (b.disabled = true));

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const tx = await window._runTransaction(userRef, (ud) => {
      if (ud === null) return;
      const h = ud.blackjack;
      if (!h || !h.active || h.phase !== "player") return;
      bjResolveDealer(ud, h);
      ud.blackjack = h;
      return ud;
    });

    if (!tx.committed) throw new Error("처리 실패");
    const h = tx.snapshot.val().blackjack;
    if (h.phase === "done") bjResultToast(h);
  } catch (e) {
    toast(e.message || "처리 실패", "error");
  } finally {
    bjBusy = false;
    renderBlackjack();
  }
}

// ============================
//  DOUBLE DOWN
// ============================
async function bjDouble() {
  if (bjBusy) return;
  const u = store.users[currentUser];
  if (!u?.blackjack?.active) return;

  bjBusy = true;
  document.querySelectorAll("#bj-controls button").forEach((b) => (b.disabled = true));

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const tx = await window._runTransaction(userRef, (ud) => {
      if (ud === null) return;
      const h = ud.blackjack;
      if (!h || !h.active || h.phase !== "player") return;
      if (h.player.length !== 2) return; // 첫 2장에서만 가능
      if ((ud.coins || 0) < h.bet) return; // 추가 베팅분 필요

      ud.coins -= h.bet; // 베팅 2배
      h.bet *= 2;
      h.doubled = true;
      h.player.push(bjDrawInto(ud)); // 딱 1장
      if (bjHandValue(h.player) > 21) {
        h.active = false;
        h.phase = "done";
        h.lastOutcome = "bust";
        h.lastPayout = 0;
      } else {
        bjResolveDealer(ud, h);
      }
      ud.blackjack = h;
      return ud;
    });

    if (!tx.committed) throw new Error("코인 부족 또는 처리 실패");
    const h = tx.snapshot.val().blackjack;
    if (h.phase === "done") bjResultToast(h);
  } catch (e) {
    toast(e.message || "처리 실패", "error");
  } finally {
    bjBusy = false;
    renderBlackjack();
  }
}
