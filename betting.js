// ============================
//  MAIN (BETTING) - 볼 기준
// ============================
let selectedSnackId = null;
let betAmount = 0;

function renderMain() {
  const u = store.users[currentUser];
  if (!u) return;

  // 자동 운영 모드에서 새 윈도우가 시작됐다면 이전 라운드 베팅을 자동 환불
  if (typeof getCurrentBettingWindowStart === "function") {
    const winStart = getCurrentBettingWindowStart();
    if (
      winStart &&
      u.bets &&
      Object.keys(u.bets).length > 0 &&
      (u.betsWindowStart || 0) < winStart
    ) {
      _refundBetsForNewWindow(winStart);
      // 트랜잭션 commit 후 onValue가 다시 renderMain을 호출하므로 여기서는 일단 진행
    }
  }
  document.getElementById("main-coin-display").textContent =
    `🎳 ${u.balls || 0}`;
  document.getElementById("main-nick-display").textContent = currentNick;

  const sb = document.getElementById("status-bar");
  sb.innerHTML = isBettingOpen()
    ? '<div class="status-banner status-open">✅ 베팅 진행 중</div>'
    : '<div class="status-banner status-closed">🔒 베팅 마감</div>';

  const totalBallsPerSnack = {};
  Object.values(store.users).forEach((usr) => {
    Object.entries(usr.bets || {}).forEach(([sid, amt]) => {
      totalBallsPerSnack[sid] = (totalBallsPerSnack[sid] || 0) + amt;
    });
  });
  const maxBalls = Math.max(
    1,
    ...Object.values(totalBallsPerSnack).concat([0]),
  );

  const el = document.getElementById("snack-list");
  if (!store.snacks || !store.snacks.length) {
    el.innerHTML =
      '<div style="color:var(--text-muted);font-size:0.85rem;text-align:center;padding:1rem">아직 간식이 등록되지 않았어요</div>';
    document.getElementById("bet-panel").style.display = "none";
    return;
  }
  const bets = u.bets || {};
  el.innerHTML = store.snacks
    .map((s) => {
      const total = totalBallsPerSnack[s.id] || 0;
      const myBet = bets[s.id] || 0;
      const pct = Math.round((total / maxBalls) * 100);
      return `
      <div class="snack-item ${selectedSnackId === s.id ? "selected" : ""}" onclick="selectSnack(${s.id})">
        <div class="snack-emoji">${s.emoji}</div>
        <div class="snack-info">
          <div class="snack-name">${s.name} ${myBet > 0 ? `<span class="tag green">내 베팅: ${myBet}🎳</span>` : ""}</div>
          <div class="snack-count">개수: ${s.count}개</div>
          <div class="snack-bar-wrap">
            <div class="snack-bar-bg"><div class="snack-bar-fill" style="width:${pct}%"></div></div>
          </div>
        </div>
        <div class="snack-total-coin">🎳 ${total}</div>
      </div>`;
    })
    .join("");

  if (selectedSnackId && isBettingOpen()) renderBetPanel();
  else document.getElementById("bet-panel").style.display = "none";
}

function selectSnack(id) {
  if (!isBettingOpen()) {
    toast("베팅이 마감되었습니다", "error");
    return;
  }
  selectedSnackId = id;
  const u = store.users[currentUser];
  betAmount = (u.bets || {})[id] || 0;
  renderMain();
}

function renderBetPanel() {
  const s = store.snacks.find((x) => x.id === selectedSnackId);
  const u = store.users[currentUser];
  if (!s || !u) return;
  const panel = document.getElementById("bet-panel");
  panel.style.display = "block";
  document.getElementById("bet-panel-name").textContent =
    `${s.emoji} ${s.name}에 베팅`;
  const inp = document.getElementById("bet-amount-display");
  if (inp) {
    if (document.activeElement !== inp) inp.value = betAmount;
    const prevBet = (u.bets || {})[selectedSnackId] || 0;
    inp.max = (u.balls || 0) + prevBet;
  }
  const prevBet = (u.bets || {})[selectedSnackId] || 0;
  document.getElementById("bet-remaining-display").textContent =
    `잔여 볼: ${(u.balls || 0) + prevBet - betAmount}개`;
}

function _clampBetToBalance(n) {
  const u = store.users[currentUser];
  if (!u) return 0;
  const prevBet = (u.bets || {})[selectedSnackId] || 0;
  const max = (u.balls || 0) + prevBet;
  if (n > max) {
    toast(`최대 ${max}🎳 까지 가능`, "error");
    return max;
  }
  return n;
}

function setBetAmount(val) {
  let n = parseInt(val);
  if (isNaN(n) || n < 0) n = 0;
  n = _clampBetToBalance(n);
  betAmount = n;
  // 입력 도중 커서 위치 보존 위해 input.value는 직접 갱신하지 않음
  const inp = document.getElementById("bet-amount-display");
  if (inp && n !== parseInt(inp.value)) inp.value = n;
  renderBetPanel();
}

function adjustBet(delta) {
  const newAmt = betAmount + delta;
  if (newAmt < 0) return;
  setBetAmount(newAmt);
}

// 새 운영 윈도우 진입 시 내 이전 라운드 베팅을 환불하고 초기화
async function _refundBetsForNewWindow(winStart) {
  if (!currentUser) return;
  if (window._saveOverride) {
    const u = store.users[currentUser];
    if (!u || !u.bets) return;
    const sum = Object.values(u.bets).reduce((a, b) => a + (b || 0), 0);
    if (sum > 0) u.balls = (u.balls || 0) + sum;
    u.bets = {};
    u.betsWindowStart = winStart;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    if (sum > 0) toast(`새 라운드 시작 — 이전 베팅 ${sum}🎳 환불`, "");
    return;
  }
  try {
    let refunded = 0;
    await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (data) => {
        if (!data) return;
        if ((data.betsWindowStart || 0) >= winStart) return; // 이미 처리됨
        const sum = Object.values(data.bets || {}).reduce(
          (a, b) => a + (b || 0),
          0,
        );
        refunded = sum;
        if (sum > 0) data.balls = (data.balls || 0) + sum;
        data.bets = {};
        data.betsWindowStart = winStart;
        return data;
      },
    );
    if (refunded > 0) {
      toast(`새 라운드 시작 — 이전 베팅 ${refunded}🎳 환불`, "");
    }
  } catch (e) {
    console.warn("[betting] window refund failed:", e?.message);
  }
}

async function placeBet() {
  const snackId = selectedSnackId;
  const newBet = betAmount;
  const winStart = typeof getCurrentBettingWindowStart === "function"
    ? getCurrentBettingWindowStart()
    : null;

  if (window._saveOverride) {
    // localStorage 폴백: 기존 직접 변경 방식
    const u = store.users[currentUser];
    if (!u.bets) u.bets = {};
    // 새 윈도우 진입이면 이전 베팅 환불
    if (winStart && (u.betsWindowStart || 0) < winStart) {
      const sum = Object.values(u.bets).reduce((a, b) => a + (b || 0), 0);
      if (sum > 0) u.balls = (u.balls || 0) + sum;
      u.bets = {};
      u.betsWindowStart = winStart;
    }
    const prevBet = u.bets[snackId] || 0;
    u.balls = (u.balls || 0) + prevBet - newBet;
    if (newBet === 0) delete u.bets[snackId];
    else u.bets[snackId] = newBet;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    selectedSnackId = null;
    betAmount = 0;
    toast("베팅 완료!", "success");
    renderMain();
    return;
  }

  // Firebase runTransaction: 잔액 검증 + 베팅 변경을 원자적으로 처리
  const btn = document.querySelector("#bet-panel .btn-primary");
  if (btn) btn.disabled = true;
  try {
    const txResult = await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (userData) => {
        if (!userData) return;
        // 새 윈도우 진입이면 이전 베팅 환불 후 진행
        if (winStart && (userData.betsWindowStart || 0) < winStart) {
          const sum = Object.values(userData.bets || {}).reduce(
            (a, b) => a + (b || 0),
            0,
          );
          if (sum > 0) userData.balls = (userData.balls || 0) + sum;
          userData.bets = {};
          userData.betsWindowStart = winStart;
        }
        const prevBet = (userData.bets || {})[snackId] || 0;
        const balls = userData.balls || 0;
        // 순 추가 비용이 잔여 볼보다 크면 abort
        if (balls + prevBet < newBet) return;
        userData.balls = balls + prevBet - newBet;
        if (!userData.bets) userData.bets = {};
        if (newBet === 0) delete userData.bets[snackId];
        else userData.bets[snackId] = newBet;
        return userData;
      },
    );
    if (!txResult.committed) {
      toast("볼이 부족해요!", "error");
      return;
    }
    selectedSnackId = null;
    betAmount = 0;
    // bet-panel을 즉시 숨김 (onValue 재렌더 전 빠른 피드백)
    document.getElementById("bet-panel").style.display = "none";
    toast("베팅 완료!", "success");
  } catch (err) {
    toast(err.message || "베팅 실패", "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

// ============================
//  MY STATUS (메인 리더보드)
// ============================
function renderMy() {
  const u = store.users[currentUser];
  if (!u) return;

  // 볼 순위 (uid가 DB 키, nick은 표시용)
  const sorted = Object.entries(store.users)
    .map(([uid, usr]) => ({
      uid,
      nick: usr.nick || uid,
      balls: usr.balls || 0,
      coins: usr.coins || 0,
    }))
    .sort((a, b) => b.balls - a.balls);
  const myRank = sorted.findIndex((x) => x.uid === currentUser) + 1;

  // 베팅 현황
  const totalBallsPerSnack = {};
  let grandTotal = 0;
  Object.values(store.users).forEach((usr) => {
    Object.entries(usr.bets || {}).forEach(([sid, amt]) => {
      totalBallsPerSnack[sid] = (totalBallsPerSnack[sid] || 0) + amt;
      grandTotal += amt;
    });
  });

  const myBets = u.bets || {};
  const myBetTotal = Object.values(myBets).reduce((a, b) => a + b, 0);

  // 운세 등급 표시
  const fortuneHtml = u.fortuneCard
    ? `<div style="text-align:center;padding:0.3rem 0.8rem;border-radius:20px;font-size:0.78rem;
        background:rgba(255,209,102,0.1);border:1px solid rgba(255,209,102,0.3);display:inline-block">
        ${u.fortuneCard.emoji} ${u.fortuneCard.name}
       </div>`
    : "";

  // 리더보드 행
  const rankHtml = sorted
    .slice(0, 10)
    .map((x, i) => {
      const medal =
        i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
      const isMe = x.uid === currentUser;
      return `
      <div style="display:flex;align-items:center;gap:0.5rem;padding:0.5rem 0.5rem;
        border-radius:8px;margin-bottom:0.3rem;
        background:${isMe ? "rgba(255,107,53,0.08)" : "transparent"};
        border:${isMe ? "1px solid rgba(255,107,53,0.3)" : "1px solid transparent"}">
        <div style="width:24px;text-align:center;font-size:${i < 3 ? "1.1rem" : "0.85rem"}">${medal}</div>
        <div style="flex:1;font-weight:${isMe ? "800" : "600"};font-size:0.88rem">${x.nick}</div>
        <div style="font-family:'Jua',sans-serif;color:var(--accent3)">🎳 ${x.balls}</div>
        <div style="font-size:0.72rem;color:var(--text-muted);min-width:40px;text-align:right">🪙${x.coins}</div>
      </div>`;
    })
    .join("");

  // 베팅 현황 바
  const betBarsHtml =
    store.snacks
      .map((s) => {
        const total = totalBallsPerSnack[s.id] || 0;
        const pct = grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0;
        const myBet = myBets[s.id] || 0;
        return `
      <div style="margin-bottom:0.6rem">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.25rem">
          <span>${s.emoji} ${s.name} ${myBet ? `<span class="tag green">${myBet}🎳</span>` : ""}</span>
          <span style="font-size:0.78rem;color:var(--text-muted)">🎳${total} (${pct}%)</span>
        </div>
        <div class="snack-bar-bg" style="height:7px">
          <div class="snack-bar-fill" style="width:${pct}%;height:100%"></div>
        </div>
      </div>`;
      })
      .join("") ||
    '<div style="color:var(--text-muted);font-size:0.82rem">간식 없음</div>';

  document.getElementById("my-status-content").innerHTML = `
    <!-- 내 현황 카드 -->
    <div class="card">
      <div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:0.75rem">
        <div style="flex:1">
          <div style="font-family:'Jua',sans-serif;font-size:1.3rem">${currentNick}</div>
          ${fortuneHtml}
        </div>
        <div style="text-align:right">
          <div style="font-family:'Jua',sans-serif;font-size:1.8rem;color:var(--accent3)">🎳 ${u.balls || 0}</div>
          <div style="font-size:0.72rem;color:var(--text-muted)">🪙 코인 ${u.coins || 0}</div>
        </div>
      </div>
      <div class="grid2">
        <div class="stat-box"><div class="stat-val" style="color:var(--accent2)">${myRank}위</div><div class="stat-label">볼 순위</div></div>
        <div class="stat-box"><div class="stat-val" style="color:var(--accent)">${myBetTotal}</div><div class="stat-label">베팅 볼</div></div>
      </div>
    </div>

    <!-- 리더보드 -->
    <div class="card">
      <div class="card-title">🏆 볼 리더보드</div>
      ${sorted.length ? rankHtml : '<div style="color:var(--text-muted);font-size:0.82rem;text-align:center;padding:0.5rem">참가자 없음</div>'}
      ${sorted.length > 10 ? `<div style="font-size:0.72rem;color:var(--text-muted);text-align:center;margin-top:0.5rem">상위 10명만 표시</div>` : ""}
    </div>

    <!-- 베팅 현황 -->
    <div class="card">
      <div class="card-title">🎯 베팅 현황</div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.75rem">총 ${grandTotal}🎳 · ${Object.keys(store.users).length}명 참가</div>
      ${betBarsHtml}
    </div>`;
}

// ============================
//  BOARD (전체 현황판)
// ============================
function renderBoard() {
  const totalBallsPerSnack = {};
  let grandTotal = 0;
  Object.values(store.users).forEach((usr) => {
    Object.entries(usr.bets || {}).forEach(([sid, amt]) => {
      totalBallsPerSnack[sid] = (totalBallsPerSnack[sid] || 0) + amt;
      grandTotal += amt;
    });
  });
  const maxBalls = Math.max(
    1,
    ...Object.values(totalBallsPerSnack).concat([0]),
  );

  // 볼 순위 (uid가 DB 키, nick은 u.nick에서 읽음)
  const sorted = Object.entries(store.users)
    .map(([uid, u]) => ({ nick: u.nick || uid, balls: u.balls || 0 }))
    .sort((a, b) => b.balls - a.balls);

  const rankHtml = sorted
    .slice(0, 10)
    .map((x, i) => {
      const medal =
        i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
      return `
      <div style="display:flex;align-items:center;gap:0.5rem;padding:0.45rem 0.5rem;
        border-radius:8px;margin-bottom:0.25rem;background:${i < 3 ? "rgba(255,209,102,0.06)" : "transparent"}">
        <div style="width:24px;text-align:center;font-size:${i < 3 ? "1.1rem" : "0.82rem"}">${medal}</div>
        <div style="flex:1;font-size:0.88rem;font-weight:600">${x.nick}</div>
        <div style="font-family:'Jua',sans-serif;color:var(--accent3)">🎳 ${x.balls}</div>
      </div>`;
    })
    .join("");

  // 온라인 현황
  const online = window._onlinePresence || {};
  const onlineEntries = Object.entries(online)
    .sort((a, b) => (b[1].lastActive || 0) - (a[1].lastActive || 0));
  const onlineCount = onlineEntries.length;
  const onlineChips = onlineEntries
    .map(([, p]) => `
      <span style="display:inline-flex;align-items:center;gap:0.3rem;
        padding:0.2rem 0.6rem;border-radius:20px;font-size:0.75rem;font-weight:700;
        background:rgba(6,214,160,0.12);border:1px solid rgba(6,214,160,0.3);
        color:var(--accent3)">
        <span style="width:6px;height:6px;border-radius:50%;background:#06d6a0;display:inline-block"></span>
        ${p.nick || "?"}
      </span>`)
    .join("");

  document.getElementById("board-content").innerHTML = `
    <div class="card" style="padding:0.75rem 1rem">
      <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:${onlineCount ? "0.6rem" : "0"}">
        <span style="font-size:0.82rem;font-weight:800;color:${onlineCount ? "var(--accent3)" : "var(--text-muted)"}">
          ${onlineCount ? "🟢" : "🔴"} 온라인 ${onlineCount}명
        </span>
      </div>
      ${onlineCount ? `<div style="display:flex;flex-wrap:wrap;gap:0.3rem">${onlineChips}</div>` : ""}
    </div>
    <div class="card">
      <div class="card-title">🏆 볼 순위</div>
      ${rankHtml || '<div style="color:var(--text-muted);font-size:0.82rem;text-align:center;padding:0.5rem">참가자 없음</div>'}
    </div>
    <div class="card">
      <div class="card-title">📊 간식별 베팅 현황</div>
      ${store.snacks
        .map((s) => {
          const total = totalBallsPerSnack[s.id] || 0;
          const pct =
            grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0;
          return `
          <div style="margin-bottom:0.9rem">
            <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.35rem">
              <span style="font-size:1.2rem">${s.emoji}</span>
              <span style="font-weight:800">${s.name}</span>
              <span style="font-size:0.75rem;color:var(--text-muted)">(${s.count}개)</span>
              <span style="margin-left:auto" class="coin-badge">🎳 ${total}</span>
            </div>
            <div class="snack-bar-bg" style="height:8px">
              <div class="snack-bar-fill" style="width:${Math.round((total / maxBalls) * 100)}%;height:100%"></div>
            </div>
            <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.2rem">전체의 ${pct}%</div>
          </div>`;
        })
        .join("")}
    </div>
    <div class="card">
      <div class="grid2">
        <div class="stat-box"><div class="stat-val">${Object.keys(store.users).length}</div><div class="stat-label">참가자</div></div>
        <div class="stat-box"><div class="stat-val">${grandTotal}</div><div class="stat-label">총 베팅 볼</div></div>
      </div>
    </div>`;
}
