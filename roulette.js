// ============================
//  ROULETTE
// ============================
const ROULETTE_RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);
const ROULETTE_SPIN_MS = 4500;

function rouletteColor(n) {
  if (n === 0) return "green";
  return ROULETTE_RED.has(n) ? "red" : "black";
}

function rouletteWins(bet, result) {
  if (result === 0) return bet.type === "number" && bet.number === 0;
  switch (bet.type) {
    case "red": return rouletteColor(result) === "red";
    case "black": return rouletteColor(result) === "black";
    case "odd": return result % 2 === 1;
    case "even": return result % 2 === 0;
    case "low": return result >= 1 && result <= 18;
    case "high": return result >= 19 && result <= 36;
    case "number": return bet.number === result;
  }
  return false;
}

function roulettePayout(bet) {
  return bet.type === "number" ? bet.amount * 36 : bet.amount * 2;
}

const ROULETTE_BET_LABELS = {
  red: "🔴 빨강",
  black: "⚫ 검정",
  odd: "홀",
  even: "짝",
  low: "1–18",
  high: "19–36",
  number: "숫자",
};

// 글로벌 상태
let rouletteSelectedType = null;
let rouletteSelectedNumber = null;
let rouletteBetAmount = 0;
let _rouletteSpinTimer = null;
let _rouletteSpinStartedFor = null;
let _roulettePending = false;

function getRoulette() {
  return (
    store.roulette || {
      round: 0,
      status: "idle",
      result: null,
      history: [],
    }
  );
}

// ============================
//  유저 페이지 렌더
// ============================
function renderRoulette() {
  const page = document.getElementById("page-roulette");
  if (!page || !page.classList.contains("active")) return;

  const u = store.users[currentUser];
  if (!u) return;

  const r = getRoulette();
  const status = r.status || "idle";
  const round = r.round || 0;

  const myBets = (u.rouletteBets || {})[round] || [];
  const myBetTotal = myBets.reduce((s, b) => s + (b.amount || 0), 0);

  const typeOptions = [
    { key: "red", label: "🔴 빨강", payout: "×2" },
    { key: "black", label: "⚫ 검정", payout: "×2" },
    { key: "odd", label: "홀", payout: "×2" },
    { key: "even", label: "짝", payout: "×2" },
    { key: "low", label: "1–18", payout: "×2" },
    { key: "high", label: "19–36", payout: "×2" },
  ];

  const typeBtns = typeOptions
    .map((opt) => {
      const isSel = rouletteSelectedType === opt.key;
      return `
        <button class="roul-opt-btn ${isSel ? "selected" : ""}"
          onclick="selectRouletteType('${opt.key}')">
          <div>${opt.label}</div>
          <div class="roul-opt-payout">${opt.payout}</div>
        </button>`;
    })
    .join("");

  const numberPicker = `
    <div class="roul-number-row">
      <input type="number" id="roulette-num-input" min="0" max="36"
        placeholder="0–36"
        value="${rouletteSelectedNumber !== null && rouletteSelectedNumber !== undefined ? rouletteSelectedNumber : ""}"
        oninput="selectRouletteNumber(this.value)"
        style="border-color:${rouletteSelectedType === "number" ? "var(--accent2)" : "var(--border)"}">
      <span class="roul-number-hint">숫자 직접 ×36</span>
    </div>`;

  const canBet = status === "open";
  const selectionLabel = rouletteSelectedType
    ? `${ROULETTE_BET_LABELS[rouletteSelectedType]}${rouletteSelectedType === "number" && rouletteSelectedNumber !== null ? ` ${rouletteSelectedNumber}` : ""}`
    : "선택 없음";

  const betControls = canBet
    ? `
    <div class="divider"></div>
    <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.4rem">
      선택: <b style="color:var(--text)">${selectionLabel}</b>
    </div>
    <div class="bet-controls">
      <button class="bet-btn" onclick="adjustRouletteBet(-1)">−</button>
      <div class="bet-num" id="roulette-bet-amount">${rouletteBetAmount}</div>
      <button class="bet-btn" onclick="adjustRouletteBet(1)">+</button>
      <button class="btn btn-primary btn-sm" onclick="placeRouletteBet()"
        style="flex:1;margin-left:0.3rem">베팅</button>
    </div>
    <div class="bet-remaining" id="roulette-bet-remaining">
      잔여 코인: ${(u.coins || 0) - rouletteBetAmount}개
    </div>`
    : "";

  const wheelHtml =
    r.result !== null &&
    r.result !== undefined &&
    (status === "spinning" || status === "done")
      ? `
    <div class="card" style="text-align:center;padding:1.5rem 1rem">
      <div class="roulette-wheel ${status === "spinning" ? "spinning" : ""}">
        <div class="roulette-number" data-color="${rouletteColor(r.result)}">${r.result}</div>
      </div>
      <div style="margin-top:0.6rem;font-size:0.78rem;color:var(--text-muted)">
        ${status === "spinning" ? "🌀 스핀 중..." : "● 결과 확정"}
      </div>
    </div>`
      : "";

  const myBetsHtml = myBets.length
    ? `
    <div class="card">
      <div class="card-title">내 베팅 (이번 라운드)</div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.4rem">
        총 ${myBetTotal}🪙 · ${myBets.length}건
      </div>
      ${myBets
        .map((b) => {
          const won =
            status === "done" && r.result !== null && rouletteWins(b, r.result);
          return `
        <div class="roul-mybet-row">
          <span>${ROULETTE_BET_LABELS[b.type]}${b.type === "number" ? ` ${b.number}` : ""}</span>
          <span style="color:var(--coin);font-weight:800">${b.amount}🪙</span>
          ${status === "done" ? `<span style="font-size:0.72rem;color:${won ? "var(--accent3)" : "#e63946"};font-weight:800">${won ? `+${roulettePayout(b)}` : "패배"}</span>` : ""}
        </div>`;
        })
        .join("")}
    </div>`
    : "";

  document.getElementById("roulette-content").innerHTML = `
    <div class="card" style="display:flex;align-items:center;justify-content:space-between">
      <div>
        <div style="font-size:0.8rem;color:var(--text-muted)">내 잔여 코인</div>
        <div style="font-family:'Jua',sans-serif;font-size:2rem;color:var(--coin)">🪙 ${u.coins || 0}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:0.72rem;color:var(--text-muted)">라운드</div>
        <div style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--accent2)">#${round}</div>
        <div style="font-size:0.7rem;font-weight:800;margin-top:0.2rem;color:${status === "open" ? "var(--accent3)" : "var(--text-muted)"}">
          ${status === "open" ? "● 베팅 오픈" : status === "spinning" ? "🌀 스핀" : status === "done" ? "● 마감" : "⏸ 대기"}
        </div>
      </div>
    </div>

    ${wheelHtml}

    ${
      canBet
        ? `
    <div class="card">
      <div class="card-title">🎯 베팅 옵션</div>
      <div class="roul-opt-grid">${typeBtns}</div>
      ${numberPicker}
      ${betControls}
    </div>`
        : status === "idle"
          ? `<div class="card" style="text-align:center;color:var(--text-muted);font-size:0.85rem;padding:1.5rem">
              🎡 관리자가 라운드를 시작하면 베팅할 수 있어요
            </div>`
          : ""
    }

    ${myBetsHtml}

    <div class="card">
      <div class="card-title">📜 최근 결과</div>
      ${renderRouletteHistory(r)}
    </div>`;

  handleRouletteSpinning(r);
}

function renderRouletteHistory(r) {
  const hist = Array.isArray(r.history)
    ? r.history
    : Object.values(r.history || {});
  if (!hist.length)
    return '<div style="color:var(--text-muted);font-size:0.78rem;text-align:center">기록 없음</div>';
  const reversed = [...hist].reverse().slice(0, 12);
  return `
    <div style="display:flex;flex-wrap:wrap;gap:0.3rem">
      ${reversed
        .map(
          (h) => `
        <div class="roul-history-chip" data-color="${rouletteColor(h.result)}" title="라운드 ${h.round}">
          ${h.result}
        </div>`
        )
        .join("")}
    </div>`;
}

// ============================
//  유저 액션
// ============================
function selectRouletteType(type) {
  if (getRoulette().status !== "open") {
    toast("베팅이 닫혀있어요", "error");
    return;
  }
  rouletteSelectedType = type;
  if (type !== "number") rouletteSelectedNumber = null;
  renderRoulette();
}

function selectRouletteNumber(val) {
  const n = parseInt(val);
  if (!isNaN(n) && n >= 0 && n <= 36) {
    rouletteSelectedNumber = n;
    rouletteSelectedType = "number";
  } else if (val === "") {
    rouletteSelectedNumber = null;
  }
}

function adjustRouletteBet(delta) {
  const u = store.users[currentUser];
  const newAmt = rouletteBetAmount + delta;
  if (newAmt < 0) return;
  if (newAmt > (u.coins || 0)) {
    toast("코인이 부족해요!", "error");
    return;
  }
  rouletteBetAmount = newAmt;
  document.getElementById("roulette-bet-amount").textContent = newAmt;
  document.getElementById("roulette-bet-remaining").textContent =
    `잔여 코인: ${(u.coins || 0) - newAmt}개`;
}

async function placeRouletteBet() {
  if (_roulettePending) return;
  if (!rouletteSelectedType) {
    toast("베팅 옵션을 선택하세요", "error");
    return;
  }
  if (
    rouletteSelectedType === "number" &&
    (rouletteSelectedNumber === null ||
      rouletteSelectedNumber < 0 ||
      rouletteSelectedNumber > 36)
  ) {
    toast("0–36 사이 숫자를 입력하세요", "error");
    return;
  }
  if (rouletteBetAmount <= 0) {
    toast("베팅 코인을 1 이상으로", "error");
    return;
  }

  const r = getRoulette();
  if (r.status !== "open") {
    toast("베팅 마감됨", "error");
    return;
  }

  const round = r.round;
  const type = rouletteSelectedType;
  const number = type === "number" ? rouletteSelectedNumber : null;
  const amount = rouletteBetAmount;

  _roulettePending = true;
  try {
    if (window._saveOverride) {
      const u = store.users[currentUser];
      if ((u.coins || 0) < amount) {
        toast("코인 부족", "error");
        return;
      }
      if (!u.rouletteBets) u.rouletteBets = {};
      if (!u.rouletteBets[round]) u.rouletteBets[round] = [];
      u.rouletteBets[round].push({ type, amount, number });
      u.coins = (u.coins || 0) - amount;
      localStorage.setItem("snackbet_store", JSON.stringify(store));
      rouletteBetAmount = 0;
      toast(
        `${ROULETTE_BET_LABELS[type]}${number !== null ? ` ${number}` : ""} ${amount}🪙 베팅!`,
        "success"
      );
      renderRoulette();
      return;
    }

    const tx = await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (data) => {
        if (!data) return;
        if ((data.coins || 0) < amount) return;
        if (!data.rouletteBets) data.rouletteBets = {};
        if (!data.rouletteBets[round]) data.rouletteBets[round] = [];
        data.rouletteBets[round].push({ type, amount, number });
        data.coins = (data.coins || 0) - amount;
        return data;
      }
    );
    if (!tx.committed) throw new Error("코인 부족");
    rouletteBetAmount = 0;
    toast(
      `${ROULETTE_BET_LABELS[type]}${number !== null ? ` ${number}` : ""} ${amount}🪙 베팅!`,
      "success"
    );
  } catch (err) {
    toast(err.message || "베팅 실패", "error");
  } finally {
    _roulettePending = false;
  }
}

// ============================
//  스피닝 & 정산
// ============================
function handleRouletteSpinning(r) {
  if (r.status !== "spinning") {
    _rouletteSpinStartedFor = null;
    return;
  }
  if (_rouletteSpinStartedFor === r.round) return;
  _rouletteSpinStartedFor = r.round;

  const closedAt = r.closedAt || Date.now();
  const elapsed = Date.now() - closedAt;
  const remaining = Math.max(0, ROULETTE_SPIN_MS - elapsed);

  if (_rouletteSpinTimer) clearTimeout(_rouletteSpinTimer);
  _rouletteSpinTimer = setTimeout(() => {
    tryResolveRoulette(r.round);
  }, remaining);
}

async function tryResolveRoulette(round) {
  if (window._saveOverride) {
    const r = store.roulette;
    if (!r || r.round !== round || r.status !== "spinning") return;
    settleRouletteFallback(r);
    renderRoulette();
    if (typeof renderAdminRoulettePanel === "function")
      renderAdminRoulettePanel();
    return;
  }

  const rRef = dbRef("store/roulette");
  const tx = await window._runTransaction(rRef, (data) => {
    if (!data) return;
    if (data.round !== round) return;
    if (data.status !== "spinning") return;
    data.status = "done";
    data.resolvedAt = Date.now();
    const hist = Array.isArray(data.history)
      ? data.history
      : Object.values(data.history || {});
    hist.push({ round, result: data.result, ts: Date.now() });
    data.history = hist;
    return data;
  });
  if (!tx.committed) return;

  const r = tx.snapshot.val();
  await distributeRoulettePayouts(round, r.result);
}

async function distributeRoulettePayouts(round, result) {
  const uids = Object.keys(store.users);
  for (const uid of uids) {
    const u = store.users[uid];
    const bets = (u.rouletteBets || {})[round];
    if (!bets || !bets.length) continue;

    let totalWin = 0;
    for (const b of bets) {
      if (rouletteWins(b, result)) totalWin += roulettePayout(b);
    }

    try {
      await window._runTransaction(
        dbRef("store/users/" + uid),
        (data) => {
          if (!data) return;
          const existing = (data.rouletteBets || {})[round];
          if (!existing || !existing.length) return;
          if (existing[0]?.paid) return; // 멱등성
          if (totalWin > 0) data.coins = (data.coins || 0) + totalWin;
          for (const b of data.rouletteBets[round]) b.paid = true;
          return data;
        }
      );
    } catch (e) {
      console.warn("[roulette] payout skipped:", uid, e?.message);
    }
  }
}

function settleRouletteFallback(r) {
  const round = r.round;
  const result = r.result;
  r.status = "done";
  r.resolvedAt = Date.now();
  const hist = Array.isArray(r.history) ? r.history : [];
  hist.push({ round, result, ts: Date.now() });
  r.history = hist;

  for (const uid of Object.keys(store.users)) {
    const u = store.users[uid];
    const bets = (u.rouletteBets || {})[round];
    if (!bets || !bets.length) continue;
    if (bets[0].paid) continue;
    let totalWin = 0;
    for (const b of bets) {
      if (rouletteWins(b, result)) totalWin += roulettePayout(b);
      b.paid = true;
    }
    if (totalWin > 0) u.coins = (u.coins || 0) + totalWin;
  }
  localStorage.setItem("snackbet_store", JSON.stringify(store));
}

// ============================
//  관리자 룰렛 패널
// ============================
function renderAdminRoulettePanel() {
  const el = document.getElementById("admin-roulette-panel");
  if (!el) return;

  const r = getRoulette();
  const status = r.status || "idle";
  const round = r.round || 0;

  let totalBets = 0;
  let totalCoins = 0;
  Object.values(store.users).forEach((u) => {
    const arr = (u.rouletteBets || {})[round] || [];
    totalBets += arr.length;
    totalCoins += arr.reduce((s, b) => s + (b.amount || 0), 0);
  });

  let actionHtml = "";
  if (status === "idle" || status === "done") {
    actionHtml = `<button class="btn btn-primary" onclick="adminRouletteNewRound()">🎡 새 라운드 시작</button>`;
  } else if (status === "open") {
    actionHtml = `
      <button class="btn btn-accent" onclick="adminRouletteSpin()">🎯 마감 & 스핀</button>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.4rem;text-align:center;line-height:1.5">
        스핀 즉시 결과 결정 → ${ROULETTE_SPIN_MS / 1000}초 애니메이션 후 정산
      </div>`;
  } else if (status === "spinning") {
    actionHtml = `<div style="text-align:center;padding:0.5rem;color:var(--accent2);font-weight:800">🌀 스핀 중...</div>`;
  }

  el.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.75rem">
      <div style="font-family:'Jua',sans-serif;font-size:1.3rem">라운드 ${round}</div>
      <span style="font-size:0.7rem;padding:0.2rem 0.6rem;border-radius:20px;font-weight:800;
        background:${status === "open" ? "rgba(6,214,160,0.15)" : "rgba(255,255,255,0.05)"};
        color:${status === "open" ? "var(--accent3)" : "var(--text-muted)"}">
        ${status === "open" ? "● 베팅 중" : status === "spinning" ? "🌀 스핀" : status === "done" ? "● 마감" : "⏸ 대기"}
      </span>
    </div>
    <div style="display:flex;gap:0.5rem;margin-bottom:0.75rem">
      <div class="stat-box" style="flex:1"><div class="stat-val">${totalBets}</div><div class="stat-label">베팅 수</div></div>
      <div class="stat-box" style="flex:1"><div class="stat-val" style="color:var(--coin)">${totalCoins}</div><div class="stat-label">총 코인</div></div>
    </div>
    ${actionHtml}
    ${
      r.result !== null && r.result !== undefined && status !== "open"
        ? `
      <div style="margin-top:0.6rem;padding:0.5rem;background:var(--surface2);border-radius:8px;text-align:center;font-size:0.85rem">
        지난 결과:
        <b style="color:${rouletteColor(r.result) === "red" ? "#e63946" : rouletteColor(r.result) === "green" ? "var(--accent3)" : "#fff"}">${r.result}</b>
      </div>`
        : ""
    }`;
}

async function adminRouletteNewRound() {
  const r = getRoulette();
  const next = (r.round || 0) + 1;
  const data = {
    round: next,
    status: "open",
    result: null,
    closedAt: null,
    resolvedAt: null,
    openedAt: Date.now(),
    history: r.history || [],
  };
  if (window._saveOverride) {
    store.roulette = data;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`룰렛 라운드 ${next} 오픈!`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("roulette_open", `라운드 ${next} 오픈`);
    renderAdminRoulettePanel();
    return;
  }
  try {
    await window._update(dbRef("store/roulette"), data);
    toast(`룰렛 라운드 ${next} 오픈!`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("roulette_open", `라운드 ${next} 오픈`);
  } catch (e) {
    toast("실패: " + (e.message || ""), "error");
  }
}

async function adminRouletteSpin() {
  const r = getRoulette();
  if (r.status !== "open") return;
  const result = Math.floor(Math.random() * 37);

  if (window._saveOverride) {
    store.roulette.status = "spinning";
    store.roulette.result = result;
    store.roulette.closedAt = Date.now();
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`🎯 결과: ${result}`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction(
        "roulette_spin",
        `라운드 ${r.round}: 결과 ${result}`
      );
    setTimeout(() => {
      const cur = store.roulette;
      if (cur && cur.status === "spinning") {
        settleRouletteFallback(cur);
        renderAdminRoulettePanel();
        renderRoulette();
      }
    }, ROULETTE_SPIN_MS);
    renderAdminRoulettePanel();
    return;
  }
  try {
    await window._update(dbRef("store/roulette"), {
      status: "spinning",
      result,
      closedAt: Date.now(),
    });
    toast(`🎯 결과: ${result}`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction(
        "roulette_spin",
        `라운드 ${r.round}: 결과 ${result}`
      );
  } catch (e) {
    toast("스핀 실패", "error");
  }
}
