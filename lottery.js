// ============================
//  LOTTERY
// ============================
const LOTTERY_NUMBER_MAX = 45;
const LOTTERY_PICK_COUNT = 6;
const LOTTERY_BALL_INTERVAL = 1000; // 공 등장 간격
const LOTTERY_DRAW_MS = LOTTERY_BALL_INTERVAL * LOTTERY_PICK_COUNT + 500;
const DEFAULT_TICKET_PRICE = 5;
const DEFAULT_LOTTERY_PAYOUTS = { 6: 500, 5: 50, 4: 10, 3: 3 };

// 글로벌 상태
let lotteryPicks = [];
let _lotteryDrawTimer = null;
let _lotteryDrawStartedFor = null;
let _lotteryPending = false;

function getLottery() {
  const l = store.lottery || {};
  return {
    round: l.round || 0,
    status: l.status || "idle",
    numbers: Array.isArray(l.numbers) ? l.numbers : Object.values(l.numbers || {}),
    payouts: l.payouts || { ...DEFAULT_LOTTERY_PAYOUTS },
    ticketPrice: l.ticketPrice || DEFAULT_TICKET_PRICE,
    drawnAt: l.drawnAt || null,
    closedAt: l.closedAt || null,
    resolvedAt: l.resolvedAt || null,
    openedAt: l.openedAt || null,
    history: l.history || [],
    schedule: l.schedule || null,
  };
}

function lotteryColorClass(n) {
  if (n <= 10) return "yellow";
  if (n <= 20) return "blue";
  if (n <= 30) return "red";
  if (n <= 40) return "grey";
  return "green";
}

function countMatches(picks, numbers) {
  const set = new Set(numbers);
  return (picks || []).filter((p) => set.has(p)).length;
}

// ============================
//  유저 페이지 렌더
// ============================
function renderLottery() {
  const page = document.getElementById("page-lottery");
  if (!page || !page.classList.contains("active")) return;

  const u = store.users[currentUser];
  if (!u) return;

  const l = getLottery();
  const round = l.round;
  const status = l.status;
  const myTickets = (u.lotteryTickets || {})[round] || [];

  // 추첨 결과 표시
  const showResults = status === "drawn" || status === "done";
  const elapsed = l.drawnAt ? Date.now() - l.drawnAt : 0;
  const visibleBalls =
    status === "done"
      ? LOTTERY_PICK_COUNT
      : status === "drawn"
        ? Math.min(LOTTERY_PICK_COUNT, Math.floor(elapsed / LOTTERY_BALL_INTERVAL) + 1)
        : 0;

  const resultBallsHtml = showResults
    ? `
    <div class="card" style="text-align:center">
      <div class="card-title">🎟️ 추첨 결과</div>
      <div class="lottery-balls">
        ${l.numbers
          .map((n, i) => {
            const visible = i < visibleBalls;
            return `<div class="lottery-ball ${lotteryColorClass(n)} ${visible ? "show" : ""}">${visible ? n : "?"}</div>`;
          })
          .join("")}
      </div>
    </div>`
    : "";

  // 번호 선택 그리드 (open 시)
  const gridHtml =
    status === "open"
      ? Array.from({ length: LOTTERY_NUMBER_MAX }, (_, i) => i + 1)
          .map((n) => {
            const isSel = lotteryPicks.includes(n);
            return `
        <button class="lottery-pick-btn ${isSel ? "selected" : ""}"
          onclick="toggleLotteryPick(${n})">${n}</button>`;
          })
          .join("")
      : "";

  const pickArea =
    status === "open"
      ? `
    <div class="card">
      <div class="card-title">🔢 번호 6개 선택 (1–${LOTTERY_NUMBER_MAX})</div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.5rem">
        티켓 1장 = <b style="color:var(--coin)">${l.ticketPrice}🪙</b> · 선택: <b style="color:var(--accent2)">${lotteryPicks.length}/${LOTTERY_PICK_COUNT}</b>
      </div>
      <div class="lottery-grid">${gridHtml}</div>
      <div style="display:flex;gap:0.4rem;margin-top:0.6rem">
        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="autoLotteryPick()">🎲 자동 선택</button>
        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="clearLotteryPick()">초기화</button>
      </div>
      <button class="btn btn-primary" style="margin-top:0.5rem" onclick="buyLotteryTicket()"
        ${lotteryPicks.length === LOTTERY_PICK_COUNT ? "" : "disabled"}>
        🎫 티켓 구매 (${l.ticketPrice}🪙)
      </button>
    </div>`
      : "";

  // 내 티켓 목록
  const myTicketsHtml = myTickets.length
    ? `
    <div class="card">
      <div class="card-title">🎫 내 티켓 (${myTickets.length}장)</div>
      ${myTickets
        .map((t) => {
          const matches = showResults ? countMatches(t.picks, l.numbers) : null;
          const payout = matches !== null ? l.payouts[matches] || 0 : null;
          const wonAmount = payout !== null ? Math.round(t.amount * payout) : null;
          return `
        <div class="lottery-ticket">
          <div class="lottery-ticket-picks">
            ${t.picks
              .map((p) => {
                const isMatched =
                  showResults &&
                  visibleBalls === LOTTERY_PICK_COUNT &&
                  l.numbers.includes(p);
                return `<span class="lottery-ticket-num ${isMatched ? "matched " + lotteryColorClass(p) : ""}">${p}</span>`;
              })
              .join("")}
          </div>
          <div class="lottery-ticket-info">
            <span style="color:var(--text-muted)">${t.amount}🪙</span>
            ${
              matches !== null && visibleBalls === LOTTERY_PICK_COUNT
                ? `<span style="font-weight:800;color:${wonAmount > 0 ? "var(--accent3)" : "#e63946"}">
                  ${matches}개 일치 ${wonAmount > 0 ? `· +${wonAmount}🪙` : "· 꽝"}
                </span>`
                : ""
            }
          </div>
        </div>`;
        })
        .join("")}
    </div>`
    : "";

  // 배당표
  const payoutsHtml = `
    <div class="card">
      <div class="card-title">💰 배당표</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.4rem;font-size:0.78rem">
        ${Object.entries(l.payouts)
          .sort(([a], [b]) => parseInt(b) - parseInt(a))
          .map(
            ([k, v]) => `
          <div style="background:var(--surface2);padding:0.5rem;border-radius:8px">
            ${k}개 일치 → <b style="color:var(--coin)">×${v}</b>
          </div>`
          )
          .join("")}
      </div>
    </div>`;

  document.getElementById("lottery-content").innerHTML = `
    <div class="card" style="display:flex;align-items:center;justify-content:space-between">
      <div>
        <div style="font-size:0.8rem;color:var(--text-muted)">내 잔여 코인</div>
        <div style="font-family:'Jua',sans-serif;font-size:2rem;color:var(--coin)">🪙 ${u.coins || 0}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:0.72rem;color:var(--text-muted)">라운드</div>
        <div style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--accent2)">#${round}</div>
        <div style="font-size:0.7rem;font-weight:800;margin-top:0.2rem;color:${status === "open" ? "var(--accent3)" : "var(--text-muted)"}">
          ${status === "open" ? "● 구매 중" : status === "drawn" ? "🎲 추첨 중" : status === "done" ? "● 종료" : "⏸ 대기"}
        </div>
      </div>
    </div>

    ${resultBallsHtml}

    ${
      status === "idle"
        ? `<div class="card" style="text-align:center;color:var(--text-muted);font-size:0.85rem;padding:1.5rem">
            🎟️ 관리자가 라운드를 시작하면 티켓을 구매할 수 있어요
          </div>`
        : pickArea
    }

    ${myTicketsHtml}

    ${payoutsHtml}

    <div class="card">
      <div class="card-title">📜 최근 결과</div>
      ${renderLotteryHistory(l)}
    </div>`;

  handleLotteryDrawing(l);
}

function renderLotteryHistory(l) {
  const hist = Array.isArray(l.history)
    ? l.history
    : Object.values(l.history || {});
  if (!hist.length)
    return '<div style="color:var(--text-muted);font-size:0.78rem;text-align:center">기록 없음</div>';
  const reversed = [...hist].reverse().slice(0, 5);
  return reversed
    .map(
      (rec) => `
    <div style="display:flex;align-items:center;gap:0.5rem;padding:0.4rem 0;border-bottom:1px solid var(--border)">
      <div style="color:var(--text-muted);font-size:0.78rem;min-width:32px">R${rec.round}</div>
      <div style="display:flex;gap:0.2rem;flex-wrap:wrap">
        ${(rec.numbers || [])
          .map(
            (n) => `<span class="lottery-mini-ball ${lotteryColorClass(n)}">${n}</span>`
          )
          .join("")}
      </div>
    </div>`
    )
    .join("");
}

// ============================
//  유저 액션
// ============================
function toggleLotteryPick(n) {
  if (getLottery().status !== "open") return;
  const idx = lotteryPicks.indexOf(n);
  if (idx >= 0) {
    lotteryPicks.splice(idx, 1);
  } else {
    if (lotteryPicks.length >= LOTTERY_PICK_COUNT) {
      toast(`${LOTTERY_PICK_COUNT}개까지만 선택 가능`, "error");
      return;
    }
    lotteryPicks.push(n);
    lotteryPicks.sort((a, b) => a - b);
  }
  renderLottery();
}

function autoLotteryPick() {
  const all = Array.from({ length: LOTTERY_NUMBER_MAX }, (_, i) => i + 1);
  const picks = [];
  while (picks.length < LOTTERY_PICK_COUNT && all.length) {
    const idx = Math.floor(Math.random() * all.length);
    picks.push(all.splice(idx, 1)[0]);
  }
  lotteryPicks = picks.sort((a, b) => a - b);
  renderLottery();
}

function clearLotteryPick() {
  lotteryPicks = [];
  renderLottery();
}

async function buyLotteryTicket() {
  if (_lotteryPending) return;
  if (lotteryPicks.length !== LOTTERY_PICK_COUNT) {
    toast(`${LOTTERY_PICK_COUNT}개 번호를 선택하세요`, "error");
    return;
  }

  const l = getLottery();
  if (l.status !== "open") {
    toast("티켓 구매 마감", "error");
    return;
  }

  const round = l.round;
  const picks = [...lotteryPicks];
  const amount = l.ticketPrice;

  _lotteryPending = true;
  try {
    if (window._saveOverride) {
      const u = store.users[currentUser];
      if ((u.coins || 0) < amount) {
        toast("코인 부족", "error");
        return;
      }
      if (!u.lotteryTickets) u.lotteryTickets = {};
      if (!u.lotteryTickets[round]) u.lotteryTickets[round] = [];
      u.lotteryTickets[round].push({ picks, amount });
      u.coins = (u.coins || 0) - amount;
      localStorage.setItem("snackbet_store", JSON.stringify(store));
      lotteryPicks = [];
      toast(`티켓 구매! (${picks.join(",")})`, "success");
      renderLottery();
      return;
    }

    const tx = await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (data) => {
        if (!data) return;
        if ((data.coins || 0) < amount) return;
        if (!data.lotteryTickets) data.lotteryTickets = {};
        if (!data.lotteryTickets[round]) data.lotteryTickets[round] = [];
        data.lotteryTickets[round].push({ picks, amount });
        data.coins = (data.coins || 0) - amount;
        return data;
      }
    );
    if (!tx.committed) throw new Error("코인 부족");
    lotteryPicks = [];
    toast(`티켓 구매!`, "success");
  } catch (err) {
    toast(err.message || "구매 실패", "error");
  } finally {
    _lotteryPending = false;
  }
}

// ============================
//  추첨 & 정산
// ============================
function handleLotteryDrawing(l) {
  if (l.status !== "drawn") {
    _lotteryDrawStartedFor = null;
    return;
  }
  if (_lotteryDrawStartedFor === l.round) {
    // 공 등장 진행도 갱신만
    const elapsed = l.drawnAt ? Date.now() - l.drawnAt : 0;
    const remaining = Math.max(0, LOTTERY_DRAW_MS - elapsed);
    if (_lotteryDrawTimer) clearTimeout(_lotteryDrawTimer);
    _lotteryDrawTimer = setTimeout(() => tryResolveLottery(l.round), remaining);
    return;
  }
  _lotteryDrawStartedFor = l.round;

  const drawnAt = l.drawnAt || Date.now();
  const elapsed = Date.now() - drawnAt;
  const remaining = Math.max(0, LOTTERY_DRAW_MS - elapsed);

  // 공이 순차 등장하도록 0.5초마다 재렌더
  const ballTick = setInterval(() => {
    renderLottery();
    if (Date.now() - drawnAt >= LOTTERY_DRAW_MS) clearInterval(ballTick);
  }, 500);

  if (_lotteryDrawTimer) clearTimeout(_lotteryDrawTimer);
  _lotteryDrawTimer = setTimeout(() => {
    clearInterval(ballTick);
    tryResolveLottery(l.round);
  }, remaining);
}

async function tryResolveLottery(round) {
  if (window._saveOverride) {
    const l = store.lottery;
    if (!l || l.round !== round || l.status !== "drawn") return;
    settleLotteryFallback(l);
    renderLottery();
    if (typeof renderAdminLotteryPanel === "function") renderAdminLotteryPanel();
    return;
  }

  const tx = await window._runTransaction(dbRef("store/lottery"), (data) => {
    if (!data) return;
    if (data.round !== round) return;
    if (data.status !== "drawn") return;
    data.status = "done";
    data.resolvedAt = Date.now();
    const hist = Array.isArray(data.history)
      ? data.history
      : Object.values(data.history || {});
    const numbers = Array.isArray(data.numbers)
      ? data.numbers
      : Object.values(data.numbers || {});
    hist.push({ round, numbers, ts: Date.now() });
    data.history = hist;
    return data;
  });
  if (!tx.committed) return;

  const l = tx.snapshot.val();
  const numbers = Array.isArray(l.numbers) ? l.numbers : Object.values(l.numbers || {});
  await distributeLotteryPayouts(round, numbers, l.payouts);
}

async function distributeLotteryPayouts(round, numbers, payouts) {
  for (const uid of Object.keys(store.users)) {
    const u = store.users[uid];
    const tickets = (u.lotteryTickets || {})[round];
    if (!tickets || !tickets.length) continue;

    let totalWin = 0;
    for (const t of tickets) {
      const matches = countMatches(t.picks, numbers);
      const mult = payouts[matches] || 0;
      if (mult > 0) totalWin += Math.round(t.amount * mult);
    }

    try {
      await window._runTransaction(dbRef("store/users/" + uid), (data) => {
        if (!data) return;
        const existing = (data.lotteryTickets || {})[round];
        if (!existing || !existing.length) return;
        if (existing[0]?.paid) return; // 멱등성
        if (totalWin > 0) data.coins = (data.coins || 0) + totalWin;
        for (const t of data.lotteryTickets[round]) t.paid = true;
        return data;
      });
    } catch (e) {
      console.warn("[lottery] payout skipped:", uid, e?.message);
    }
  }
}

function settleLotteryFallback(l) {
  const round = l.round;
  const numbers = Array.isArray(l.numbers) ? l.numbers : Object.values(l.numbers || {});
  l.status = "done";
  l.resolvedAt = Date.now();
  const hist = Array.isArray(l.history) ? l.history : [];
  hist.push({ round, numbers, ts: Date.now() });
  l.history = hist;

  for (const uid of Object.keys(store.users)) {
    const u = store.users[uid];
    const tickets = (u.lotteryTickets || {})[round];
    if (!tickets || !tickets.length) continue;
    if (tickets[0].paid) continue;
    let totalWin = 0;
    for (const t of tickets) {
      const matches = countMatches(t.picks, numbers);
      const mult = l.payouts[matches] || 0;
      if (mult > 0) totalWin += Math.round(t.amount * mult);
      t.paid = true;
    }
    if (totalWin > 0) u.coins = (u.coins || 0) + totalWin;
  }
  localStorage.setItem("snackbet_store", JSON.stringify(store));
}

// ============================
//  관리자 복권 패널
// ============================
function renderAdminLotteryPanel() {
  const el = document.getElementById("admin-lottery-panel");
  if (!el) return;

  const l = getLottery();
  const status = l.status;
  const round = l.round;

  let totalTickets = 0;
  let totalCoins = 0;
  Object.values(store.users).forEach((u) => {
    const arr = (u.lotteryTickets || {})[round] || [];
    totalTickets += arr.length;
    totalCoins += arr.reduce((s, t) => s + t.amount, 0);
  });

  let actionHtml = "";
  if (status === "idle" || status === "done") {
    actionHtml = `<button class="btn btn-primary" onclick="adminLotteryNewRound()">🎟️ 새 라운드 시작</button>`;
  } else if (status === "open") {
    actionHtml = `
      <button class="btn btn-accent" onclick="adminLotteryDraw()">🎲 마감 & 추첨</button>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.4rem;text-align:center">
        ${LOTTERY_PICK_COUNT}개 번호 추첨 → ${LOTTERY_DRAW_MS / 1000}초 애니메이션 후 정산
      </div>`;
  } else if (status === "drawn") {
    actionHtml = `<div style="text-align:center;padding:0.5rem;color:var(--accent2);font-weight:800">🎲 추첨 중...</div>`;
  }

  // 배당표 편집
  const payoutsEdit = [6, 5, 4, 3]
    .map(
      (k) => `
    <div style="display:flex;align-items:center;gap:0.4rem;padding:0.3rem 0">
      <span style="flex:1;font-size:0.82rem">${k}개 일치 ×</span>
      <input type="number" value="${l.payouts[k] || 0}" min="0" step="1"
        onchange="adminSetLotteryPayout(${k}, this.value)"
        style="width:64px;padding:0.3rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem;text-align:center">
    </div>`
    )
    .join("");

  el.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
      <div style="font-family:'Jua',sans-serif;font-size:1.3rem">라운드 ${round}</div>
      <span style="font-size:0.7rem;padding:0.2rem 0.6rem;border-radius:20px;font-weight:800;
        background:${status === "open" ? "rgba(6,214,160,0.15)" : "rgba(255,255,255,0.05)"};
        color:${status === "open" ? "var(--accent3)" : "var(--text-muted)"}">
        ${status === "open" ? "● 판매" : status === "drawn" ? "🎲 추첨" : status === "done" ? "● 종료" : "⏸ 대기"}
      </span>
    </div>

    <div style="display:flex;align-items:center;gap:0.4rem;margin-bottom:0.6rem">
      <span style="font-size:0.78rem;color:var(--text-muted);flex:1">티켓 가격</span>
      <input type="number" value="${l.ticketPrice}" min="1"
        onchange="adminSetLotteryPrice(this.value)"
        style="width:64px;padding:0.3rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem;text-align:center">
      <span style="font-size:0.78rem;color:var(--text-muted)">🪙</span>
    </div>

    <div style="font-size:0.7rem;font-weight:800;color:var(--text-muted);margin-bottom:0.3rem;text-transform:uppercase;letter-spacing:0.05em">배당표</div>
    ${payoutsEdit}

    <div style="display:flex;gap:0.5rem;margin:0.75rem 0">
      <div class="stat-box" style="flex:1"><div class="stat-val">${totalTickets}</div><div class="stat-label">티켓 수</div></div>
      <div class="stat-box" style="flex:1"><div class="stat-val" style="color:var(--coin)">${totalCoins}</div><div class="stat-label">총 코인</div></div>
    </div>

    ${actionHtml}

    ${
      l.numbers && l.numbers.length && status !== "open"
        ? `
      <div style="margin-top:0.6rem;text-align:center">
        <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:0.3rem">지난 추첨</div>
        <div style="display:flex;gap:0.2rem;justify-content:center;flex-wrap:wrap">
          ${l.numbers.map((n) => `<span class="lottery-mini-ball ${lotteryColorClass(n)}">${n}</span>`).join("")}
        </div>
      </div>`
        : ""
    }
    ${typeof renderScheduleEditor === "function" ? renderScheduleEditor("lottery", l.schedule) : ""}`;
}

async function adminLotteryNewRound() {
  const l = getLottery();
  const next = (l.round || 0) + 1;
  const data = {
    round: next,
    status: "open",
    numbers: [],
    payouts: l.payouts || { ...DEFAULT_LOTTERY_PAYOUTS },
    ticketPrice: l.ticketPrice || DEFAULT_TICKET_PRICE,
    closedAt: null,
    drawnAt: null,
    resolvedAt: null,
    openedAt: Date.now(),
    history: l.history || [],
  };
  if (window._saveOverride) {
    store.lottery = data;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`복권 라운드 ${next} 오픈!`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("lottery_open", `라운드 ${next} 오픈`);
    renderAdminLotteryPanel();
    return;
  }
  try {
    await window._update(dbRef("store/lottery"), data);
    toast(`복권 라운드 ${next} 오픈!`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("lottery_open", `라운드 ${next} 오픈`);
  } catch (e) {
    toast("실패: " + (e.message || ""), "error");
  }
}

async function adminLotteryDraw() {
  const l = getLottery();
  if (l.status !== "open") return;

  // 1~LOTTERY_NUMBER_MAX 중 LOTTERY_PICK_COUNT개 비복원 추첨
  const all = Array.from({ length: LOTTERY_NUMBER_MAX }, (_, i) => i + 1);
  const numbers = [];
  while (numbers.length < LOTTERY_PICK_COUNT && all.length) {
    const idx = Math.floor(Math.random() * all.length);
    numbers.push(all.splice(idx, 1)[0]);
  }
  numbers.sort((a, b) => a - b);

  if (window._saveOverride) {
    store.lottery.status = "drawn";
    store.lottery.numbers = numbers;
    store.lottery.drawnAt = Date.now();
    store.lottery.closedAt = Date.now();
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`🎲 추첨: ${numbers.join(", ")}`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction(
        "lottery_draw",
        `라운드 ${l.round}: [${numbers.join(",")}]`
      );
    setTimeout(() => {
      const cur = store.lottery;
      if (cur && cur.status === "drawn") {
        settleLotteryFallback(cur);
        renderAdminLotteryPanel();
        renderLottery();
      }
    }, LOTTERY_DRAW_MS);
    renderAdminLotteryPanel();
    return;
  }

  try {
    await window._update(dbRef("store/lottery"), {
      status: "drawn",
      numbers,
      drawnAt: Date.now(),
      closedAt: Date.now(),
    });
    toast(`🎲 추첨 완료!`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction(
        "lottery_draw",
        `라운드 ${l.round}: [${numbers.join(",")}]`
      );
  } catch (e) {
    toast("실패", "error");
  }
}

async function adminSetLotteryPayout(matches, val) {
  const n = parseInt(val);
  if (isNaN(n) || n < 0) return;
  if (window._saveOverride) {
    if (!store.lottery) store.lottery = {};
    if (!store.lottery.payouts) store.lottery.payouts = { ...DEFAULT_LOTTERY_PAYOUTS };
    store.lottery.payouts[matches] = n;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`${matches}개 일치 → ×${n}`, "success");
    return;
  }
  await window._update(dbRef("store/lottery/payouts"), { [matches]: n });
  toast(`${matches}개 일치 → ×${n}`, "success");
}

async function adminSetLotteryPrice(val) {
  const n = parseInt(val);
  if (isNaN(n) || n < 1) return;
  if (window._saveOverride) {
    if (!store.lottery) store.lottery = {};
    store.lottery.ticketPrice = n;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`티켓 가격 ${n}🪙`, "success");
    return;
  }
  await window._update(dbRef("store/lottery"), { ticketPrice: n });
  toast(`티켓 가격 ${n}🪙`, "success");
}
