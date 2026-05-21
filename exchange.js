// ============================
//  EXCHANGE (환전소)
// ============================
let exchangeAmount = 1;
let _exchangeTimer = null;

// 현재 단계 계산 (startedAt 기준 경과 시간)
function currentExStage() {
  const ex = store.exchange || {};
  if (!ex.startedAt) return 0;
  const elapsedMin = (Date.now() - ex.startedAt) / 60000;
  const intervalMin = ex.intervalMin || 10;
  const rates = Array.isArray(ex.rates) ? ex.rates : [100, 200, 500];
  return Math.min(Math.floor(elapsedMin / intervalMin), rates.length - 1);
}

function currentRate() {
  const ex = store.exchange || {};
  const rates = Array.isArray(ex.rates) ? ex.rates : [100, 200, 500];
  return rates[currentExStage()];
}

function secUntilNextStage() {
  const ex = store.exchange || {};
  if (!ex.startedAt) return null;
  const rates = Array.isArray(ex.rates) ? ex.rates : [100, 200, 500];
  const stage = currentExStage();
  if (stage >= rates.length - 1) return null;
  const intervalMs = (ex.intervalMin || 10) * 60000;
  const nextAt = ex.startedAt + intervalMs * (stage + 1);
  return Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
}

function formatSec(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m}분 ${sec}초` : `${sec}초`;
}

function renderExchange() {
  const u = store.users[currentUser];
  if (!u) return;

  const ex = store.exchange || {};
  const rates = Array.isArray(ex.rates) ? ex.rates : [100, 200, 500];
  const stage = currentExStage();
  const rate = rates[stage];
  const maxBalls = Math.floor((u.coins || 0) / rate);
  const secsLeft = secUntilNextStage();
  const notStarted = !ex.startedAt;

  const stageHtml = rates
    .map(
      (r, i) => `
    <div style="flex:1;text-align:center;padding:0.5rem 0.3rem;border-radius:8px;font-size:0.72rem;
      background:${i === stage ? "rgba(255,107,53,0.2)" : i < stage ? "rgba(255,255,255,0.04)" : "transparent"};
      border:1px solid ${i === stage ? "var(--accent)" : "var(--border)"};
      color:${i === stage ? "var(--accent)" : "var(--text-muted)"}">
      <div style="font-weight:800">${r}</div>
      <div style="font-size:0.65rem">코인/볼</div>
      ${i < stage ? '<div style="font-size:0.6rem;margin-top:2px">↑완료</div>' : ""}
      ${i === stage ? '<div style="font-size:0.6rem;margin-top:2px;color:var(--accent)">▶현재</div>' : ""}
    </div>`,
    )
    .join("");

  const countdownHtml = !notStarted
    ? secsLeft !== null
      ? `<div style="text-align:center;margin-top:0.6rem;font-size:0.78rem;color:var(--text-muted)">
           다음 단계까지 <span id="exchange-countdown" style="color:var(--accent);font-weight:800">${formatSec(secsLeft)}</span>
         </div>`
      : `<div style="text-align:center;margin-top:0.6rem;font-size:0.75rem;color:var(--text-muted)">최고 단계입니다</div>`
    : "";

  document.getElementById("exchange-content").innerHTML = `
    <div class="card">
      <div class="card-title">💱 현재 환율</div>
      ${
        notStarted
          ? `<div style="text-align:center;padding:1rem;color:var(--text-muted);font-size:0.85rem">⏳ 게임 시작 전입니다</div>`
          : `<div style="text-align:center;margin-bottom:1rem">
            <div style="font-family:'Jua',sans-serif;font-size:2.8rem;color:var(--accent)">
              ${rate}<span style="font-size:1.2rem;color:var(--text-muted)">코인</span>
              <span style="font-size:1.5rem;color:var(--text-muted);margin:0 0.3rem">=</span>
              1<span style="font-size:1.2rem;color:var(--text-muted)">볼</span>
            </div>
          </div>
          <div style="display:flex;gap:0.4rem;margin-bottom:0.3rem">${stageHtml}</div>
          ${countdownHtml}`
      }
    </div>

    <div class="card">
      <div class="card-title">🎳 볼 환전</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem">
        <span style="font-size:0.8rem;color:var(--text-muted)">보유 코인</span>
        <span style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--coin)">🪙 ${u.coins || 0}</span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem">
        <span style="font-size:0.8rem;color:var(--text-muted)">보유 볼</span>
        <span style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--accent3)">🎳 ${u.balls || 0}</span>
      </div>
      <div class="divider"></div>
      <div style="font-size:0.82rem;color:var(--text-muted);margin:0.75rem 0 0.5rem">환전할 볼 수</div>
      <div class="bet-controls" style="margin-top:0">
        <button class="bet-btn" onclick="adjustExchange(-1)">−</button>
        <input type="number" class="bet-num" id="exchange-amount-display" min="1"
          inputmode="numeric" value="${exchangeAmount}" style="width:80px"
          oninput="setExchangeAmount(this.value)">
        <button class="bet-btn" onclick="adjustExchange(1)">+</button>
        <button class="btn btn-primary btn-sm" onclick="adjustExchange(${Math.max(0, maxBalls - exchangeAmount)})" style="flex:1;margin-left:0.3rem">최대</button>
      </div>
      <div style="font-size:0.78rem;color:var(--text-muted);text-align:center;margin-top:0.4rem" id="exchange-cost-display">
        필요 코인: ${exchangeAmount * rate}🪙 → ${exchangeAmount}볼 획득
      </div>
      <button class="btn btn-accent" style="margin-top:0.75rem" onclick="doExchange()"
        ${notStarted || maxBalls < 1 ? 'disabled style="opacity:0.4;pointer-events:none"' : ""}>
        🎳 볼로 환전하기
      </button>
      ${
        notStarted
          ? '<div style="text-align:center;font-size:0.78rem;color:var(--text-muted);margin-top:0.5rem">게임 시작 후 환전 가능합니다</div>'
          : maxBalls < 1
            ? `<div style="text-align:center;font-size:0.78rem;color:#e63946;margin-top:0.5rem">코인 부족 (최소 ${rate}코인 필요)</div>`
            : ""
      }
    </div>

    <div class="card" style="font-size:0.78rem;color:var(--text-muted);line-height:1.7">
      ⏱️ 시간이 지날수록 볼 1개당 필요 코인이 올라갑니다.<br>
      💡 일찍 환전할수록 더 많은 볼을 받을 수 있어요!<br>
      ⚠️ <b style="color:#e63946">한 번 볼로 환전하면 다시 코인으로 되돌릴 수 없습니다.</b>
    </div>`;

  if (exchangeAmount > maxBalls && maxBalls >= 1) exchangeAmount = maxBalls;
  if (exchangeAmount < 1) exchangeAmount = 1;

  startExchangeCountdown();
  renderRescue();
}

function startExchangeCountdown() {
  if (_exchangeTimer) {
    clearInterval(_exchangeTimer);
    _exchangeTimer = null;
  }
  const ex = store.exchange || {};
  if (!ex.startedAt) return;
  _exchangeTimer = setInterval(() => {
    const el = document.getElementById("exchange-countdown");
    if (!el) {
      clearInterval(_exchangeTimer);
      _exchangeTimer = null;
      return;
    }
    const secsLeft = secUntilNextStage();
    if (secsLeft === null) {
      el.textContent = "최고 단계";
      clearInterval(_exchangeTimer);
      _exchangeTimer = null;
      return;
    }
    // 단계 전환 감지 → 전체 재렌더
    const curStage = currentExStage();
    const rates = Array.isArray(ex.rates) ? ex.rates : [100, 200, 500];
    const stageEl = document.querySelector(
      '#exchange-content .card:first-child [style*="2.8rem"]',
    );
    if (
      stageEl &&
      !stageEl.textContent.trimStart().startsWith(String(rates[curStage]))
    ) {
      renderExchange();
      return;
    }
    el.textContent = formatSec(secsLeft);
  }, 1000);
}

function setExchangeAmount(val) {
  const u = store.users[currentUser];
  if (!u) return;
  const rate = currentRate();
  const maxBalls = Math.floor((u.coins || 0) / rate);
  let n = parseInt(val);
  if (isNaN(n) || n < 1) n = 1;
  if (n > maxBalls) {
    toast(`최대 ${maxBalls}볼 까지 가능`, "error");
    n = Math.max(1, maxBalls);
  }
  exchangeAmount = n;
  const inp = document.getElementById("exchange-amount-display");
  if (inp && document.activeElement !== inp) inp.value = n;
  const cost = document.getElementById("exchange-cost-display");
  if (cost) cost.textContent = `필요 코인: ${n * rate}🪙 → ${n}볼 획득`;
}

function adjustExchange(delta) {
  const newAmt = exchangeAmount + delta;
  if (newAmt < 1) return;
  setExchangeAmount(newAmt);
}

async function doExchange() {
  const ex = store.exchange || {};
  if (!ex.startedAt) {
    toast("게임이 시작되지 않았어요", "error");
    return;
  }

  const amount = exchangeAmount;
  const rate = currentRate();
  const cost = amount * rate;

  if (window._saveOverride) {
    // localStorage 폴백: 기존 직접 변경 방식
    const u = store.users[currentUser];
    if ((u.coins || 0) < cost) { toast("코인이 부족해요!", "error"); return; }
    u.coins -= cost;
    u.balls = (u.balls || 0) + amount;
    if (!u.exchangeLocked) u.exchangeLocked = true;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`🎳 ${amount}볼 환전 완료! 볼은 코인으로 되돌릴 수 없어요.`, "success");
    exchangeAmount = 1;
    renderExchange();
    return;
  }

  // Firebase runTransaction: 코인 차감 + 볼 지급을 원자적으로 처리
  const btn = document.querySelector('.btn-accent[onclick="doExchange()"]');
  if (btn) btn.disabled = true;
  try {
    const txResult = await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (userData) => {
        if (!userData) return;
        if ((userData.coins || 0) < cost) return; // 코인 부족 → abort
        userData.coins = (userData.coins || 0) - cost;
        userData.balls = (userData.balls || 0) + amount;
        userData.exchangeLocked = true;
        return userData;
      },
    );
    if (!txResult.committed) {
      toast("코인이 부족해요!", "error");
      return;
    }
    toast(`🎳 ${amount}볼 환전 완료! 볼은 코인으로 되돌릴 수 없어요.`, "success");
    exchangeAmount = 1;
    // onValue 리스너가 자동으로 renderExchange() 호출
  } catch (err) {
    toast(err.message || "환전 실패", "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

// ============================
//  관리자 환전소 섹션
// ============================
function renderAdminExchange() {
  const ex = store.exchange || {};
  const rates = Array.isArray(ex.rates) ? ex.rates : [100, 200, 500];
  const intervalMin = ex.intervalMin || 10;
  const isRunning = !!ex.startedAt;
  const stage = currentExStage();

  let statusHtml = isRunning
    ? `<div style="font-size:0.75rem;color:var(--accent3)">▶ 진행 중 · 경과 ${Math.floor((Date.now() - ex.startedAt) / 60000)}분 · ${stage + 1}단계 (${rates[stage]}코인/볼)</div>`
    : `<div style="font-size:0.75rem;color:var(--text-muted)">⏸ 시작 전</div>`;

  document.getElementById("admin-exchange-section").innerHTML = `
    <div style="margin-bottom:0.75rem">${statusHtml}</div>
    <div style="display:flex;gap:0.5rem;margin-bottom:1rem">
      <button class="btn btn-primary btn-sm" onclick="exchangeStart()" ${isRunning ? 'disabled style="opacity:0.4"' : ""}>▶ 게임 시작</button>
      <button class="btn btn-secondary btn-sm" onclick="exchangeStop()" ${!isRunning ? 'disabled style="opacity:0.4"' : ""}>⏹ 초기화</button>
    </div>
    <div style="display:flex;gap:0.5rem;align-items:flex-end;margin-bottom:0.4rem">
      <div style="flex:1">
        <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:0.3rem">환율 단계 (쉼표 구분)</div>
        <input type="text" id="exchange-rates-input" value="${rates.join(", ")}"
          style="width:100%;padding:0.6rem 0.8rem;background:var(--surface2);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:0.85rem;outline:none">
      </div>
      <div style="width:80px">
        <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:0.3rem">간격(분)</div>
        <input type="number" id="exchange-interval-input" value="${intervalMin}" min="1"
          style="width:100%;padding:0.6rem 0.8rem;background:var(--surface2);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:0.85rem;outline:none">
      </div>
      <button class="btn btn-secondary btn-sm" onclick="exchangeSaveSettings()">저장</button>
    </div>
    <div style="font-size:0.7rem;color:var(--text-muted)">예: 100, 200, 500 / 10분 → 10분 후 200코인, 20분 후 500코인/볼</div>`;
}

async function exchangeStart() {
  if (window._saveOverride) {
    if (!store.exchange) store.exchange = {};
    store.exchange.startedAt = Date.now();
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("게임 시작! 환율 타이머 시작됨", "success");
    renderAdminExchange();
    return;
  }
  await window._update(dbRef("store/exchange"), { startedAt: Date.now() });
  toast("게임 시작! 환율 타이머 시작됨", "success");
  // onValue → renderAdmin() → renderAdminExchange()
}

async function exchangeStop() {
  if (window._saveOverride) {
    if (!store.exchange) return;
    store.exchange.startedAt = null;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("환전소 초기화됨", "success");
    renderAdminExchange();
    return;
  }
  await window._update(dbRef("store/exchange"), { startedAt: null });
  toast("환전소 초기화됨", "success");
}

async function exchangeSaveSettings() {
  const rawRates = document.getElementById("exchange-rates-input").value;
  const rates = rawRates
    .split(",")
    .map((s) => parseInt(s.trim()))
    .filter((n) => !isNaN(n) && n > 0);
  const intervalMin =
    parseInt(document.getElementById("exchange-interval-input").value) || 10;
  if (!rates.length) {
    toast("올바른 환율을 입력하세요", "error");
    return;
  }
  if (window._saveOverride) {
    if (!store.exchange) store.exchange = {};
    store.exchange.rates = rates;
    store.exchange.intervalMin = intervalMin;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`저장 완료 · ${intervalMin}분마다 자동 상승`, "success");
    renderAdminExchange();
    return;
  }
  await window._update(dbRef("store/exchange"), { rates, intervalMin });
  toast(`저장 완료 · ${intervalMin}분마다 자동 상승`, "success");
}
