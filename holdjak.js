// ============================
//  HOLDJAK
// ============================
let hjSelectedChoice = null;
let hjBetAmount = 0;
let hjCountdownTimer = null;
let hjCountdownRunning = false;
let hjBetPending = false; // 베팅 트랜잭션 진행 중 여부
const HJ_DURATION = 50;

// HTML 특수문자 이스케이프 (관리자 패널 XSS 방지)
function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function startCountdown() {
  if (hjCountdownRunning) return;
  if (hjCountdownTimer) {
    clearInterval(hjCountdownTimer);
    hjCountdownTimer = null;
  }
  hjCountdownRunning = true;

  hjCountdownTimer = setInterval(() => {
    const hj = store.holdjak;
    if (!hj || !hj.open || !hj.openedAt) {
      clearInterval(hjCountdownTimer);
      hjCountdownTimer = null;
      hjCountdownRunning = false;
      return;
    }
    const elapsed = Math.floor((Date.now() - hj.openedAt) / 1000);
    const remaining = HJ_DURATION - elapsed;

    if (document.getElementById("page-holdjak")?.classList.contains("active")) {
      updateCountdownUI(remaining);
    }

    if (remaining <= 0) {
      clearInterval(hjCountdownTimer);
      hjCountdownTimer = null;
      hjCountdownRunning = false;

      // 카운트다운 종료 시 결과 자동 처리 (트랜잭션으로 중복 정산 방지)
      if (hj.open && !hj.result) {
        const isRandom = hj.mode === "random";
        const autoOn = !!hj.schedule?.enabled;
        if (isRandom || autoOn) {
          const oddProb = Math.max(0, Math.min(100, parseInt(hj.oddProb ?? 50)));
          const result = Math.random() * 100 < oddProb ? "odd" : "even";
          hjSetResult(result);
        } else if (hj.pendingResult) {
          hjSetResult(hj.pendingResult);
        }
      }
    }
  }, 500);
}

function updateCountdownUI(remaining) {
  const card = document.getElementById("hj-countdown-card");
  const numEl = document.getElementById("hj-countdown-num");
  const barEl = document.getElementById("hj-countdown-bar");
  if (!card || !numEl || !barEl) return;

  if (remaining > 0) {
    card.style.display = "block";
    numEl.textContent = remaining;
    numEl.className = "countdown-num" + (remaining <= 3 ? " urgent" : "");
    barEl.style.width = Math.max(0, (remaining / HJ_DURATION) * 100) + "%";
    barEl.style.background =
      remaining <= 10
        ? "linear-gradient(90deg, #e63946, #ff6b35)"
        : remaining <= 20
          ? "linear-gradient(90deg, #ff6b35, #ffd166)"
          : "linear-gradient(90deg, #06d6a0, #ffd166)";
  } else {
    card.style.display = "none";
  }
}

function renderHoldjak() {
  const u = store.users[currentUser];
  if (!u) return;
  const hj = store.holdjak || {};
  const round = hj.round || 1;

  document.getElementById("hj-round-label").textContent = `라운드 ${round}`;
  document.getElementById("hj-coin-display").textContent = `🪙 ${u.coins || 0}`;

  const myBet = (u.hjBets || {})[round] || null;
  const summaryEl = document.getElementById("hj-mybets-summary");
  if (myBet) {
    summaryEl.innerHTML = `<span class="tag ${myBet.choice === "odd" ? "" : "green"}">${myBet.choice === "odd" ? "홀🔥" : "짝⚡"}</span><br>${myBet.amount}🪙 베팅 완료`;
  } else {
    summaryEl.textContent = "아직 베팅 안 함";
  }

  const sb = document.getElementById("hj-status-bar");
  sb.innerHTML = hj.open
    ? '<div class="status-banner status-open">✅ 베팅 수락 중</div>'
    : '<div class="status-banner status-closed">🔒 베팅 마감</div>';

  if (hj.open && hj.openedAt) {
    const elapsed = Math.floor((Date.now() - hj.openedAt) / 1000);
    updateCountdownUI(HJ_DURATION - elapsed);
    startCountdown();
  } else {
    document.getElementById("hj-countdown-card").style.display = "none";
  }

  const resultBanner = document.getElementById("hj-result-banner");
  if (hj.result) {
    const isOdd = hj.result === "odd";
    const won = myBet && myBet.choice === hj.result;
    resultBanner.style.display = "block";
    resultBanner.innerHTML = `
      <div class="card" style="text-align:center;border-color:${isOdd ? "rgba(255,107,53,0.5)" : "rgba(255,209,102,0.5)"}">
        <div style="font-family:'Jua',sans-serif;font-size:2.5rem;margin-bottom:0.3rem">${isOdd ? "🔥 홀!" : "⚡ 짝!"}</div>
        ${
          myBet
            ? `<div style="font-size:1rem;font-weight:800;color:${won ? "var(--accent3)" : "#e63946"}">
              ${won ? `+${Math.round(myBet.amount * (parseFloat((store.holdjak || {}).multiplier) || 2) - myBet.amount)}🪙 획득!` : `-${myBet.amount}🪙 손실`}</div>`
            : '<div style="color:var(--text-muted);font-size:0.85rem">이번 라운드 베팅 없음</div>'
        }
      </div>`;
  } else {
    resultBanner.style.display = "none";
  }

  const betCard = document.getElementById("hj-bet-card");
  betCard.style.display = !hj.open || myBet || hj.result ? "none" : "block";
  document.getElementById("hj-btn-odd").style.opacity =
    hjSelectedChoice === "even" ? "0.4" : "1";
  document.getElementById("hj-btn-even").style.opacity =
    hjSelectedChoice === "odd" ? "0.4" : "1";

  // 실시간 베팅 현황
  let oddTotal = 0,
    evenTotal = 0,
    oddCount = 0,
    evenCount = 0;
  Object.values(store.users).forEach((usr) => {
    const b = (usr.hjBets || {})[round];
    if (!b) return;
    if (b.choice === "odd") {
      oddTotal += b.amount;
      oddCount++;
    } else {
      evenTotal += b.amount;
      evenCount++;
    }
  });
  const mult = parseFloat(hj.multiplier) || 2;
  document.getElementById("hj-live-status").innerHTML = `
    <div style="font-size:0.72rem;color:var(--text-muted);text-align:right;margin-bottom:0.3rem">배율 ×${mult}</div>
    <div style="display:flex;gap:0.5rem">
      <div class="stat-box" style="flex:1;border:1px solid rgba(255,107,53,0.3)">
        <div class="stat-val" style="color:#ff6b35;font-size:1.4rem">${oddTotal}🪙</div>
        <div class="stat-label">홀 🔥 (${oddCount}명)</div>
      </div>
      <div class="stat-box" style="flex:1;border:1px solid rgba(255,209,102,0.3)">
        <div class="stat-val" style="font-size:1.4rem">${evenTotal}🪙</div>
        <div class="stat-label">짝 ⚡ (${evenCount}명)</div>
      </div>
    </div>`;

  // 라운드 기록
  const latestEl = document.getElementById("hj-history-latest");
  const allEl = document.getElementById("hj-history-all");
  const toggleIcon = document.getElementById("hj-history-toggle-icon");
  const hist = Array.isArray(hj.history)
    ? hj.history
    : Object.values(hj.history || {});
  if (!hist.length) {
    if (latestEl)
      latestEl.innerHTML =
        '<div style="color:var(--text-muted);font-size:0.82rem;text-align:center;padding:0.3rem">아직 기록 없음</div>';
    if (allEl) allEl.innerHTML = "";
  } else {
    const reversed = [...hist].reverse();
    const makeRow = (h) => {
      const myPast = (u.hjBets || {})[h.round] || null;
      const won = myPast && myPast.choice === h.result;
      const gain =
        myPast && won ? Math.round(myPast.amount * mult - myPast.amount) : 0;
      return `
        <div class="user-row">
          <div style="color:var(--text-muted);font-size:0.8rem">R${h.round}</div>
          <div style="font-weight:800">${h.result === "odd" ? "🔥 홀" : "⚡ 짝"}</div>
          <div style="font-size:0.78rem;color:${myPast ? (won ? "var(--accent3)" : "#e63946") : "var(--text-muted)"}">
            ${myPast ? (won ? `+${gain}🪙` : `-${myPast.amount}🪙`) : "베팅 없음"}
          </div>
        </div>`;
    };
    if (latestEl) latestEl.innerHTML = makeRow(reversed[0]);
    if (allEl) allEl.innerHTML = reversed.slice(1).map(makeRow).join("");
    if (toggleIcon)
      toggleIcon.style.display = reversed.length > 1 ? "" : "none";
  }
}

function selectHJ(choice) {
  if (!store.holdjak.open) {
    toast("베팅이 마감됐어요", "error");
    return;
  }
  hjSelectedChoice = choice;
  hjBetAmount = 0;
  document.getElementById("hj-choice-area").style.display = "block";
  document.getElementById("hj-btn-odd").style.opacity =
    choice === "even" ? "0.4" : "1";
  document.getElementById("hj-btn-even").style.opacity =
    choice === "odd" ? "0.4" : "1";
  updateHJBetDisplay();
}

function setHJBetAmount(val) {
  const u = store.users[currentUser];
  if (!u) return;
  // 입력값은 음수가 아닌 정수로만 보정한다. 잔액 초과 여부는 베팅 확정
  // 시점(placeHJBet)에서 검증하므로, 오타로 전액이 베팅되는 일이 없다.
  let n = parseInt(val);
  if (isNaN(n) || n < 0) n = 0;
  hjBetAmount = n;
  const inp = document.getElementById("hj-bet-amount");
  if (inp && n !== parseInt(inp.value)) inp.value = n;
  updateHJBetDisplay();
}

function adjustHJBet(delta) {
  const newAmt = hjBetAmount + delta;
  if (newAmt < 0) return;
  setHJBetAmount(newAmt);
}

function updateHJBetDisplay() {
  const u = store.users[currentUser];
  const inp = document.getElementById("hj-bet-amount");
  if (inp) {
    if (document.activeElement !== inp) inp.value = hjBetAmount;
    inp.max = u.coins || 0;
  }
  const remaining = (u.coins || 0) - hjBetAmount;
  document.getElementById("hj-bet-remaining").textContent =
    remaining < 0
      ? `보유 코인 부족 (최대 ${u.coins || 0}개)`
      : `잔여 코인: ${remaining}개`;
}

// ============================
//  베팅 (Firebase Transaction)
// ============================
async function placeHJBet() {
  if (hjBetPending) return;

  if (!hjSelectedChoice) {
    toast("홀/짝을 선택하세요", "error");
    return;
  }
  if (hjBetAmount <= 0) {
    toast("베팅 코인을 1개 이상 설정하세요", "error");
    return;
  }
  const myCoins = store.users[currentUser]?.coins || 0;
  if (hjBetAmount > myCoins) {
    toast(`보유 코인(${myCoins})을 초과했어요`, "error");
    return;
  }

  const hj = store.holdjak;
  if (!hj.open) {
    toast("베팅이 마감됐어요", "error");
    return;
  }

  const round = hj.round;
  const choice = hjSelectedChoice;
  const amount = hjBetAmount;

  hjBetPending = true;

  try {
    const userRef = dbRef("store/users/" + currentUser);
    const txResult = await window._runTransaction(userRef, (userData) => {
      if (userData === null) return;                          // 유저 없음 → abort
      if ((userData.coins || 0) < amount) return;            // 코인 부족 → abort
      if ((userData.hjBets || {})[round]) return;            // 이미 베팅 → abort

      if (!userData.hjBets) userData.hjBets = {};
      userData.hjBets[round] = { choice, amount };
      userData.coins = (userData.coins || 0) - amount;
      return userData; // 커밋
    });

    if (!txResult.committed) {
      throw new Error("코인이 부족하거나 이미 베팅했어요.");
    }

    hjSelectedChoice = null;
    hjBetAmount = 0;
    toast("베팅 완료!", "success");
    // UI는 store.js onValue 리스너가 Firebase 변경 감지 후 자동 갱신
  } catch (err) {
    toast(err.message || "베팅 실패", "error");
  } finally {
    hjBetPending = false;
  }
}

function toggleHJHistory() {
  const allEl = document.getElementById("hj-history-all");
  const icon = document.getElementById("hj-history-toggle-icon");
  if (!allEl) return;
  const isOpen = allEl.style.display === "block";
  allEl.style.display = isOpen ? "none" : "block";
  if (icon) icon.textContent = isOpen ? "▼ 펼치기" : "▲ 접기";
}

function hjToggleHistory() {
  toggleHJHistory();
}

// ---- 관리자 홀짝 ----
let hjPreSelected = null;

function renderAdminHoldjak() {
  renderAdmin();
}

function hjPreSelect(result) {
  hjPreSelected = result;
  document.getElementById("hj-pre-odd").style.outline =
    result === "odd" ? "2px solid #ff6b35" : "none";
  document.getElementById("hj-pre-even").style.outline =
    result === "even" ? "2px solid #ffd166" : "none";
  toast(`${result === "odd" ? "🔥 홀" : "⚡ 짝"} 선택됨 (비공개)`, "success");
}

function renderAdminHJSection() {
  const hj = store.holdjak || {};
  const round = hj.round || 1;
  const isOpen = hj.open;
  const hasResult = !!hj.result;
  const mode = hj.mode || "admin";
  const isRandom = mode === "random";
  const oddProb = Math.max(0, Math.min(100, parseInt(hj.oddProb ?? 50)));
  const autoOn = !!hj.schedule?.enabled;
  const inAutoWindow =
    autoOn && typeof isWithinSchedule === "function" && isWithinSchedule(hj.schedule);

  let oddTotal = 0,
    evenTotal = 0,
    rows = "";

  // XSS 방지: escHtml로 닉네임 이스케이프
  Object.entries(store.users).forEach(([nick, u]) => {
    const b = (u.hjBets || {})[round];
    if (!b) return;
    if (b.choice === "odd") oddTotal += b.amount;
    else evenTotal += b.amount;
    rows += `<div class="user-row" style="font-size:0.8rem">
      <div class="user-nick">${escHtml(nick)}</div>
      <div style="font-weight:800">${b.choice === "odd" ? "🔥홀" : "⚡짝"}</div>
      <div class="user-coins">${b.amount}🪙</div>
    </div>`;
  });

  const resultLabel = hasResult
    ? `<span style="color:${hj.result === "odd" ? "#ff6b35" : "#ffd166"};font-weight:800">
        ${hj.result === "odd" ? "🔥 홀" : "⚡ 짝"} 공개됨
       </span>`
    : "";

  document.getElementById("admin-hj-panel").innerHTML = `
    <!-- 라운드 헤더 -->
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem">
      <div style="font-family:'Jua',sans-serif;font-size:1.4rem">라운드 ${round}</div>
      <div style="display:flex;align-items:center;gap:0.5rem">
        <span style="font-size:0.75rem;padding:0.25rem 0.6rem;border-radius:20px;font-weight:800;
          background:${isOpen ? "rgba(6,214,160,0.15)" : "rgba(230,57,70,0.15)"};
          color:${isOpen ? "var(--accent3)" : "#e63946"}">
          ${isOpen ? "● 오픈" : "● 마감"}
        </span>
        ${resultLabel}
      </div>
    </div>

    ${autoOn ? `
    <!-- 자동 운영 상태 배너 -->
    <div style="margin-bottom:1rem;padding:0.6rem 0.75rem;border-radius:10px;
      background:${inAutoWindow ? "rgba(6,214,160,0.12)" : "rgba(255,209,102,0.1)"};
      border:1px solid ${inAutoWindow ? "rgba(6,214,160,0.3)" : "rgba(255,209,102,0.25)"}">
      <div style="font-size:0.82rem;font-weight:800;color:${inAutoWindow ? "var(--accent3)" : "#ffd166"}">
        ${inAutoWindow ? "🔄 자동 운영 중 (라운드 자동 진행)" : "⏸ 자동 운영 ON · 운영 시간 외"}
      </div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.2rem">
        운영 시간대 안에서 ${(typeof HJ_DURATION !== "undefined" ? HJ_DURATION : 50)}초 베팅 → 자동 결과 공개(홀 ${oddProb}%) → 다음 라운드를 반복합니다.
        아래 수동 조작은 자동 운영을 끈 경우에만 사용하세요.
      </div>
    </div>` : ""}

    <!-- 모드 선택 (R4) -->
    <div style="margin-bottom:1rem">
      <div style="font-size:0.72rem;color:var(--text-muted);font-weight:800;margin-bottom:0.4rem;text-transform:uppercase;letter-spacing:0.05em">
        결과 결정 방식
      </div>
      <div style="display:flex;gap:0.5rem">
        <button onclick="adminSetHJMode('admin')"
          style="flex:1;padding:0.5rem;border-radius:8px;border:2px solid ${mode === "admin" ? "var(--accent3)" : "var(--border)"};
            background:${mode === "admin" ? "rgba(6,214,160,0.15)" : "var(--surface2)"};
            color:${mode === "admin" ? "var(--accent3)" : "var(--text-muted)"};font-size:0.82rem;font-weight:800;cursor:pointer">
          🎛 어드민 결정
        </button>
        <button onclick="adminSetHJMode('random')"
          style="flex:1;padding:0.5rem;border-radius:8px;border:2px solid ${isRandom ? "#ffd166" : "var(--border)"};
            background:${isRandom ? "rgba(255,209,102,0.15)" : "var(--surface2)"};
            color:${isRandom ? "#ffd166" : "var(--text-muted)"};font-size:0.82rem;font-weight:800;cursor:pointer">
          🎲 랜덤
        </button>
      </div>
      ${isRandom ? `
      <div style="display:flex;align-items:center;gap:0.5rem;margin-top:0.5rem;
        padding:0.5rem 0.75rem;background:var(--surface2);border-radius:8px">
        <span style="font-size:0.78rem;color:var(--text-muted);flex:1">홀 확률</span>
        <input type="number" value="${oddProb}" min="0" max="100" step="1"
          style="width:60px;padding:0.3rem 0.4rem;background:var(--surface);border:1px solid var(--border);
            border-radius:6px;color:var(--text);font-size:0.9rem;text-align:center;outline:none"
          onchange="adminSetHJOddProb(this.value)">
        <span style="font-size:0.78rem;color:var(--text-muted)">% (짝 ${100 - oddProb}%)</span>
      </div>` : ""}
    </div>

    <!-- 배율 설정 -->
    <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:1rem;
      padding:0.6rem 0.75rem;background:var(--surface2);border-radius:10px">
      <span style="font-size:0.78rem;color:var(--text-muted);flex:1">당첨 배율</span>
      <input type="number" value="${parseFloat(hj.multiplier) || 2}" step="0.1" min="0.1"
        style="width:70px;padding:0.3rem 0.5rem;background:var(--surface);border:1px solid var(--border);
          border-radius:8px;color:var(--text);font-size:0.9rem;text-align:center;outline:none"
        onchange="hjSaveMultiplier(this.value)">
      <span style="font-size:0.78rem;color:var(--text-muted)">배</span>
    </div>

    <!-- STEP 1: 결과 선택 (어드민 모드만) -->
    ${!isRandom ? `
    <div style="margin-bottom:1rem;opacity:${isOpen ? "0.5" : "1"}">
      <div style="font-size:0.72rem;color:var(--text-muted);font-weight:800;margin-bottom:0.4rem;text-transform:uppercase;letter-spacing:0.05em">
        ${isOpen ? "✓ 결과 선택됨" : "① 결과 선택 (비공개)"}
      </div>
      <div style="display:flex;gap:0.5rem">
        <button id="hj-pre-odd" onclick="hjPreSelect('odd')"
          style="flex:1;padding:0.7rem;border-radius:10px;border:2px solid rgba(255,107,53,${hjPreSelected === "odd" ? "0.8" : "0.3"});
            background:rgba(255,107,53,${hjPreSelected === "odd" ? "0.2" : "0.08"});
            color:#ff6b35;font-size:1rem;font-weight:800;cursor:pointer;
            outline:${hjPreSelected === "odd" ? "2px solid #ff6b35" : "none"};outline-offset:2px">
          🔥 홀
        </button>
        <button id="hj-pre-even" onclick="hjPreSelect('even')"
          style="flex:1;padding:0.7rem;border-radius:10px;border:2px solid rgba(255,209,102,${hjPreSelected === "even" ? "0.8" : "0.3"});
            background:rgba(255,209,102,${hjPreSelected === "even" ? "0.2" : "0.08"});
            color:#ffd166;font-size:1rem;font-weight:800;cursor:pointer;
            outline:${hjPreSelected === "even" ? "2px solid #ffd166" : "none"};outline-offset:2px">
          ⚡ 짝
        </button>
      </div>
    </div>` : `
    <div style="margin-bottom:1rem;padding:0.6rem 0.75rem;background:rgba(255,209,102,0.08);
      border:1px solid rgba(255,209,102,0.2);border-radius:10px">
      <div style="font-size:0.8rem;color:#ffd166;font-weight:800">🎲 랜덤 모드</div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.2rem">
        카운트다운 종료 시 자동으로 결과가 결정됩니다. (홀 ${oddProb}% / 짝 ${100 - oddProb}%)
      </div>
    </div>`}

    <!-- STEP 2: 베팅 오픈/마감 -->
    <div style="margin-bottom:1rem">
      <div style="font-size:0.72rem;color:var(--text-muted);font-weight:800;margin-bottom:0.4rem;text-transform:uppercase;letter-spacing:0.05em">
        ${isRandom ? "① 베팅 오픈" : "② 베팅 오픈"}
      </div>
      <button onclick="hjToggleOpen()"
        style="width:100%;padding:0.75rem;border-radius:10px;border:none;font-size:1rem;font-weight:800;cursor:pointer;
          background:${isOpen ? "rgba(230,57,70,0.2)" : "rgba(6,214,160,0.2)"};
          color:${isOpen ? "#e63946" : "var(--accent3)"}">
        ${isOpen ? "🔒 마감하고 결과 공개" : "✅ 베팅 오픈하기"}
      </button>
    </div>

    <!-- 베팅 현황 -->
    <div style="display:flex;gap:0.5rem;margin-bottom:${rows ? "0.6rem" : "0"}">
      <div class="stat-box" style="flex:1;border:1px solid rgba(255,107,53,0.3)">
        <div class="stat-val" style="color:#ff6b35;font-size:1.3rem">${oddTotal}</div>
        <div class="stat-label">홀 🔥</div>
      </div>
      <div class="stat-box" style="flex:1;border:1px solid rgba(255,209,102,0.3)">
        <div class="stat-val" style="font-size:1.3rem">${evenTotal}</div>
        <div class="stat-label">짝 ⚡</div>
      </div>
    </div>
    ${rows ? `<div style="max-height:160px;overflow-y:auto;margin-bottom:0.75rem">${rows}</div>` : ""}

    <!-- STEP 3: 다음 라운드 -->
    <div style="border-top:1px solid var(--border);padding-top:0.75rem;margin-top:0.25rem">
      <button onclick="hjNextRound()"
        style="width:100%;padding:0.65rem;border-radius:10px;border:1px solid var(--border);
          background:${hasResult ? "rgba(255,209,102,0.1)" : "var(--surface2)"};
          color:${hasResult ? "var(--accent2)" : "var(--text-muted)"};
          font-size:0.9rem;font-weight:800;cursor:${hasResult ? "pointer" : "not-allowed"}">
        ${hasResult ? `다음 라운드 (${round + 1}) →` : "결과 공개 후 다음 라운드 가능"}
      </button>
    </div>

    <!-- 자동 운영 (라운드 단위) -->
    <div style="border-top:1px solid var(--border);padding-top:0.75rem;margin-top:0.75rem">
      ${typeof renderScheduleEditor === "function" ? renderScheduleEditor("holdjak", hj.schedule, "window") : ""}
    </div>`;
}

// ============================
//  관리자 액션 (targeted _update)
// ============================

async function hjSaveMultiplier(val) {
  const n = parseFloat(val);
  if (isNaN(n) || n <= 0) {
    toast("올바른 배율을 입력하세요", "error");
    return;
  }
  const mult = Math.round(n * 100) / 100;
  try {
    await window._update(dbRef("store/holdjak"), { multiplier: mult });
    toast(`배율 ×${mult} 저장`, "success");
  } catch (err) {
    toast("저장 실패", "error");
  }
}

async function hjToggleOpen() {
  if (!store.holdjak.open) {
    const isRandom = (store.holdjak.mode || "admin") === "random";
    if (!isRandom && !hjPreSelected) {
      toast("먼저 결과(홀/짝)를 선택해주세요!", "error");
      return;
    }
    try {
      await window._update(dbRef("store/holdjak"), {
        open: true,
        result: null,
        pendingResult: isRandom ? null : hjPreSelected,
        openedAt: Date.now(),
      });
      toast("베팅 오픈! 50초 카운트다운 시작", "success");
    } catch (err) {
      toast("오픈 실패: " + (err.message || ""), "error");
    }
  } else {
    // 베팅 마감 = 즉시 결과 공개 + 정산.
    // (결과 공개 경로가 50초 카운트다운뿐이라, 결과 없이 닫기만 하면
    //  hjNextRound(result 필요)·자동 진행(resolvedAt 필요)이 모두 막혀
    //  라운드가 영구히 멈추는 dead-state가 발생했었음)
    const hj = store.holdjak;
    if (hj.result) {
      renderAdminHJSection();
      return;
    }
    const isRandom = (hj.mode || "admin") === "random";
    let result = hj.pendingResult;
    if (isRandom || !result) {
      const oddProb = Math.max(0, Math.min(100, parseInt(hj.oddProb ?? 50)));
      result = Math.random() * 100 < oddProb ? "odd" : "even";
    }
    await hjSetResult(result);
  }
  renderAdminHJSection();
}

// ============================
//  결과 정산 (R4: 어드민/랜덤 모드)
//  - 당첨자별 runTransaction으로 원자적 지급
//  - holdjak 상태는 _update로 타깃 업데이트
//  - 멱등성 보장: wonAmount가 이미 있으면 재지급 안 함
// ============================
async function hjSetResult(result) {

  const hj = store.holdjak;
  if (!hj) return;

  const round = hj.round;

  const mult = parseFloat(hj.multiplier);
  const safeMult =
    !isNaN(mult) && mult > 0
      ? Math.round(mult * 1000) / 1000
      : 2;

  hjPreSelected = null;

  // ============================
  // 1. holdjak result 확정 (transaction)
  // ============================

  let tx;

  try {

    tx = await window._runTransaction(
      dbRef("store/holdjak"),
      (hjData) => {

        if (!hjData) return;

        // 이미 결과 있으면 abort (정상 상황)
        if (hjData.result) return;

        const hist = Array.isArray(hjData.history)
          ? hjData.history
          : Object.values(hjData.history || {});

        hist.push({
          round: hjData.round,
          result,
          multiplier: safeMult
        });

        hjData.result = result;
        hjData.open = false;
        hjData.openedAt = null;
        hjData.pendingResult = null;
        hjData.resolvedAt = Date.now(); // 결과 공개 시각 (자동 다음 라운드 진행 기준)
        hjData.history = hist;

        return hjData;
      }
    );

  } catch (err) {

    // abort 또는 경쟁 실패 → 정상 상황 → 무시
    console.warn("[holdjak] transaction skipped:", err?.message);

    return;
  }

  // 다른 클라이언트가 이미 처리함 → 정상 → 종료
  if (!tx || !tx.committed) {
    return;
  }

  // ============================
  // 2. 당첨자 코인 지급
  // ============================

  const winners = Object.entries(store.users).filter(
    ([, u]) => {

      const b = (u.hjBets || {})[round];

      return b && b.choice === result;
    }
  );

  for (const [nick, u] of winners) {

    const b = u.hjBets[round];

    const wonAmount =
      Math.max(0, Math.round(b.amount * safeMult));

    try {

      await window._runTransaction(
        dbRef(`store/users/${nick}`),
        (userData) => {

          if (!userData) return;

          const existingBet =
            (userData.hjBets || {})[round];

          // 이미 지급된 경우 skip (멱등성)
          if (existingBet?.wonAmount !== undefined)
            return;

          userData.coins =
            (userData.coins || 0) + wonAmount;

          if (userData.hjBets?.[round]) {

            userData.hjBets[round].wonAmount =
              wonAmount;
          }

          return userData;
        }
      );

    } catch (err) {

      console.warn(
        `[holdjak] payout skipped: ${nick}`,
        err?.message
      );
    }
  }

  // ============================
  // 3. 성공 UI
  // ============================

  const multLabel =
    safeMult < 1
      ? `×${safeMult} (감소)`
      : `×${safeMult}`;

  toast(
    `${result === "odd"
      ? "🔥 홀"
      : "⚡ 짝"} 공개! 배율 ${multLabel} 정산됨`,
    "success"
  );

  renderAdminHJSection();
}

async function hjNextRound() {
  if (!store.holdjak.result) {
    toast("먼저 결과를 입력하세요", "error");
    return;
  }
  const nextRound = (store.holdjak.round || 1) + 1;
  try {
    await window._update(dbRef("store/holdjak"), {
      round: nextRound,
      result: null,
      open: false,
      openedAt: null,
      pendingResult: null,
    });
    hjPreSelected = null;
    toast(`라운드 ${nextRound} 시작!`, "success");
  } catch (err) {
    toast("라운드 전환 실패", "error");
  }
  renderAdminHJSection();
}

async function adminSetHJMode(mode) {
  if (mode !== "admin" && mode !== "random") return;
  try {
    await window._update(dbRef("store/holdjak"), { mode });
    toast(mode === "random" ? "🎲 랜덤 모드로 설정됨" : "🎛 어드민 결정 모드로 설정됨", "success");
  } catch (err) {
    toast("모드 설정 실패", "error");
  }
  renderAdminHJSection();
}

async function adminSetHJOddProb(val) {
  const n = Math.max(0, Math.min(100, Math.round(parseFloat(val))));
  if (isNaN(n)) return;
  try {
    await window._update(dbRef("store/holdjak"), { oddProb: n });
    toast(`홀 확률 ${n}% / 짝 ${100 - n}% 저장`, "success");
  } catch (err) {
    toast("저장 실패", "error");
  }
  renderAdminHJSection();
}
