// ============================
//  STOCK / COIN MARKET
// ============================
const STOCK_HISTORY_LEN = 10;
const DEFAULT_VOLATILITY = 0.15; // ±15%
const STOCK_AUTO_INTERVAL_MS = 30_000; // 30초

const DEFAULT_STOCKS = [
  { id: "s1", name: "럭키샵", emoji: "🍀", price: 100, prevPrice: 100, history: [100] },
  { id: "s2", name: "피자집", emoji: "🍕", price: 80, prevPrice: 80, history: [80] },
  { id: "s3", name: "게임코인", emoji: "🎮", price: 150, prevPrice: 150, history: [150] },
  { id: "s4", name: "다이아", emoji: "💎", price: 200, prevPrice: 200, history: [200] },
];

// 글로벌 상태
let _stockSelectedAsset = null;
let _stockTradeQty = 1;
let _stockTradePending = false;
let _stockAutoTimer = null;

function getStockMarket() {
  const sm = store.stockMarket || {};
  const assets = sm.assets
    ? Array.isArray(sm.assets)
      ? sm.assets
      : Object.values(sm.assets)
    : DEFAULT_STOCKS.map((x) => ({ ...x, history: [...x.history] }));
  return {
    assets,
    lastUpdated: sm.lastUpdated || null,
    volatility: sm.volatility || DEFAULT_VOLATILITY,
  };
}

function _stockHistoryOf(asset) {
  return Array.isArray(asset.history)
    ? asset.history
    : Object.values(asset.history || {});
}

// ============================
//  유저 페이지 렌더
// ============================
function renderStock() {
  const page = document.getElementById("page-stock");
  if (!page || !page.classList.contains("active")) return;

  const u = store.users[currentUser];
  if (!u) return;

  const sm = getStockMarket();
  const positions = u.stockPositions || {};

  const totalAssetValue = sm.assets.reduce((sum, a) => {
    const pos = positions[a.id];
    return sum + (pos?.qty || 0) * a.price;
  }, 0);
  const totalCostBasis = sm.assets.reduce((sum, a) => {
    const pos = positions[a.id];
    return sum + (pos?.qty || 0) * (pos?.avgPrice || 0);
  }, 0);
  const pnl = totalAssetValue - totalCostBasis;

  const cardsHtml = sm.assets
    .map((a) => {
      const change = a.prevPrice > 0 ? ((a.price - a.prevPrice) / a.prevPrice) * 100 : 0;
      const changeColor = change > 0 ? "var(--accent3)" : change < 0 ? "#e63946" : "var(--text-muted)";
      const changeStr = (change >= 0 ? "+" : "") + change.toFixed(1) + "%";
      const pos = positions[a.id];
      const isSel = _stockSelectedAsset === a.id;
      return `
      <div class="stock-card ${isSel ? "selected" : ""}" onclick="selectStockAsset('${a.id}')">
        <div class="stock-card-row">
          <div style="font-size:1.6rem">${a.emoji || "📈"}</div>
          <div style="flex:1;min-width:0">
            <div style="font-weight:800;font-size:0.95rem">${escHtml(a.name)}</div>
            <div style="font-size:0.7rem;color:var(--text-muted)">
              ${pos && pos.qty > 0 ? `${pos.qty}주 · 평단 ${pos.avgPrice}🪙` : "보유 없음"}
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-family:'Jua',sans-serif;font-size:1.2rem;color:var(--coin)">🪙 ${a.price}</div>
            <div style="font-size:0.72rem;font-weight:800;color:${changeColor}">${changeStr}</div>
          </div>
        </div>
        ${renderStockSparkline(_stockHistoryOf(a))}
      </div>`;
    })
    .join("");

  const selAsset = sm.assets.find((x) => x.id === _stockSelectedAsset);
  const selPos = selAsset ? positions[selAsset.id] : null;
  const tradeHtml = selAsset
    ? `
    <div class="card">
      <div class="card-title">💱 ${selAsset.emoji} ${escHtml(selAsset.name)} 거래</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem">
        <span style="font-size:0.78rem;color:var(--text-muted)">현재가</span>
        <span style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--coin)">🪙 ${selAsset.price}</span>
      </div>
      ${selPos && selPos.qty > 0 ? `
        <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:0.4rem">
          <span>보유 ${selPos.qty}주 (평단 ${selPos.avgPrice}🪙)</span>
          <span style="color:${selPos.avgPrice < selAsset.price ? "var(--accent3)" : selPos.avgPrice > selAsset.price ? "#e63946" : "var(--text-muted)"};font-weight:800">
            ${(((selAsset.price - selPos.avgPrice) / selPos.avgPrice) * 100).toFixed(1)}%
          </span>
        </div>` : ""}
      <div class="divider"></div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.4rem">거래 수량</div>
      <div class="bet-controls">
        <button class="bet-btn" onclick="adjustStockQty(-1)">−</button>
        <input type="number" class="bet-num" id="stock-qty" min="1"
          inputmode="numeric" value="${_stockTradeQty}"
          oninput="setStockQty(this.value)">
        <button class="bet-btn" onclick="adjustStockQty(1)">+</button>
        <button class="btn btn-secondary btn-sm" onclick="adjustStockQty(10)">+10</button>
      </div>
      <div class="bet-remaining">
        예상 비용: ${selAsset.price * _stockTradeQty}🪙 · 잔여 코인: ${u.coins || 0}🪙
      </div>
      <div style="display:flex;gap:0.5rem;margin-top:0.6rem">
        <button class="btn btn-primary btn-sm" style="flex:1" onclick="tradeStockBuy()">📈 매수</button>
        <button class="btn btn-danger btn-sm" style="flex:1"
          onclick="tradeStockSell()"
          ${!selPos || selPos.qty < _stockTradeQty ? 'disabled style="opacity:0.4"' : ""}>
          📉 매도
        </button>
      </div>
    </div>`
    : "";

  document.getElementById("stock-content").innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-size:0.8rem;color:var(--text-muted)">잔여 코인</div>
          <div style="font-family:'Jua',sans-serif;font-size:1.8rem;color:var(--coin)">🪙 ${u.coins || 0}</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:0.78rem;color:var(--text-muted)">자산 평가액</div>
          <div style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--accent2)">🪙 ${totalAssetValue}</div>
          ${totalCostBasis > 0 ? `<div style="font-size:0.7rem;font-weight:800;color:${pnl > 0 ? "var(--accent3)" : pnl < 0 ? "#e63946" : "var(--text-muted)"}">${pnl >= 0 ? "+" : ""}${pnl}🪙 평가손익</div>` : ""}
        </div>
      </div>
    </div>

    ${cardsHtml}

    ${tradeHtml}

    <div class="card" style="font-size:0.72rem;color:var(--text-muted);line-height:1.6">
      💡 시세는 관리자가 틱을 실행할 때마다 ±${Math.round(sm.volatility * 100)}% 범위에서 변동합니다<br>
      📊 차트는 최근 ${STOCK_HISTORY_LEN}개 시세 추이 (스파크라인)
    </div>`;
}

function renderStockSparkline(history) {
  if (!history || history.length < 2) return "";
  const w = 280;
  const h = 32;
  const max = Math.max(...history);
  const min = Math.min(...history);
  const range = max - min || 1;
  const step = w / (history.length - 1);
  const points = history
    .map((v, i) => `${(i * step).toFixed(1)},${(h - ((v - min) / range) * h).toFixed(1)}`)
    .join(" ");
  const lastChange = history[history.length - 1] - history[0];
  const color =
    lastChange > 0 ? "#06d6a0" : lastChange < 0 ? "#e63946" : "#a7a9be";
  return `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"
      style="width:100%;height:32px;margin-top:0.4rem;display:block">
      <polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" points="${points}"/>
    </svg>`;
}

// ============================
//  유저 액션
// ============================
function selectStockAsset(id) {
  if (_stockSelectedAsset === id) {
    _stockSelectedAsset = null;
  } else {
    _stockSelectedAsset = id;
    _stockTradeQty = 1;
  }
  renderStock();
}

function setStockQty(val) {
  let n = parseInt(val);
  if (isNaN(n) || n < 1) n = 1;
  _stockTradeQty = n;
  const inp = document.getElementById("stock-qty");
  // 사용자가 input에 직접 타이핑 중이면 full re-render는 건너뜀 (focus 유지)
  if (inp && document.activeElement === inp) return;
  if (inp) inp.value = n;
  renderStock();
}

function adjustStockQty(delta) {
  const newQty = _stockTradeQty + delta;
  if (newQty < 1) return;
  setStockQty(newQty);
}

async function tradeStockBuy() {
  if (_stockTradePending) return;
  if (!_stockSelectedAsset) return;
  const sm = getStockMarket();
  const asset = sm.assets.find((a) => a.id === _stockSelectedAsset);
  if (!asset) return;
  const qty = _stockTradeQty;
  if (qty < 1) return;
  const price = asset.price;
  const cost = price * qty;

  _stockTradePending = true;
  try {
    if (window._saveOverride) {
      const u = store.users[currentUser];
      if ((u.coins || 0) < cost) {
        toast("코인 부족", "error");
        return;
      }
      if (!u.stockPositions) u.stockPositions = {};
      const prev = u.stockPositions[asset.id] || { qty: 0, avgPrice: 0 };
      const totalQty = prev.qty + qty;
      u.stockPositions[asset.id] = {
        qty: totalQty,
        avgPrice: Math.round((prev.avgPrice * prev.qty + price * qty) / totalQty),
      };
      u.coins = (u.coins || 0) - cost;
      localStorage.setItem("snackbet_store", JSON.stringify(store));
      toast(`📈 ${asset.name} ${qty}주 매수 (-${cost}🪙)`, "success");
      renderStock();
      return;
    }

    const tx = await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (data) => {
        if (!data) return;
        if ((data.coins || 0) < cost) return;
        if (!data.stockPositions) data.stockPositions = {};
        const prev = data.stockPositions[asset.id] || { qty: 0, avgPrice: 0 };
        const totalQty = prev.qty + qty;
        data.stockPositions[asset.id] = {
          qty: totalQty,
          avgPrice: Math.round(
            (prev.avgPrice * prev.qty + price * qty) / totalQty
          ),
        };
        data.coins = (data.coins || 0) - cost;
        return data;
      }
    );
    if (!tx.committed) throw new Error("코인 부족");
    toast(`📈 ${asset.name} ${qty}주 매수 (-${cost}🪙)`, "success");
  } catch (e) {
    toast(e.message || "매수 실패", "error");
  } finally {
    _stockTradePending = false;
  }
}

async function tradeStockSell() {
  if (_stockTradePending) return;
  if (!_stockSelectedAsset) return;
  const sm = getStockMarket();
  const asset = sm.assets.find((a) => a.id === _stockSelectedAsset);
  if (!asset) return;
  const qty = _stockTradeQty;
  if (qty < 1) return;
  const price = asset.price;
  const proceeds = price * qty;

  _stockTradePending = true;
  try {
    if (window._saveOverride) {
      const u = store.users[currentUser];
      const pos = (u.stockPositions || {})[asset.id];
      if (!pos || pos.qty < qty) {
        toast("보유 수량 부족", "error");
        return;
      }
      pos.qty -= qty;
      if (pos.qty === 0) delete u.stockPositions[asset.id];
      u.coins = (u.coins || 0) + proceeds;
      localStorage.setItem("snackbet_store", JSON.stringify(store));
      toast(`📉 ${asset.name} ${qty}주 매도 (+${proceeds}🪙)`, "success");
      renderStock();
      return;
    }

    const tx = await window._runTransaction(
      dbRef("store/users/" + currentUser),
      (data) => {
        if (!data) return;
        const pos = (data.stockPositions || {})[asset.id];
        if (!pos || pos.qty < qty) return;
        pos.qty -= qty;
        if (pos.qty === 0) delete data.stockPositions[asset.id];
        else data.stockPositions[asset.id] = pos;
        data.coins = (data.coins || 0) + proceeds;
        return data;
      }
    );
    if (!tx.committed) throw new Error("보유 부족");
    toast(`📉 ${asset.name} ${qty}주 매도 (+${proceeds}🪙)`, "success");
    if (_stockTradeQty >
      ((store.users[currentUser]?.stockPositions || {})[asset.id]?.qty || 0))
      _stockTradeQty = 1;
  } catch (e) {
    toast(e.message || "매도 실패", "error");
  } finally {
    _stockTradePending = false;
  }
}

// ============================
//  관리자 주식 패널
// ============================
function renderAdminStockPanel() {
  const el = document.getElementById("admin-stock-panel");
  if (!el) return;

  const sm = getStockMarket();

  const assetsEditHtml = sm.assets
    .map(
      (a, i) => `
    <div class="stock-edit-row">
      <input type="text" value="${escHtml(a.emoji || "📈")}" maxlength="4"
        onchange="adminEditStock(${i}, 'emoji', this.value)"
        style="width:42px;padding:0.3rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:1rem;text-align:center">
      <input type="text" value="${escHtml(a.name)}" maxlength="12"
        onchange="adminEditStock(${i}, 'name', this.value)"
        style="flex:1;padding:0.3rem 0.5rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem">
      <input type="number" value="${a.price}" min="1"
        onchange="adminEditStock(${i}, 'price', this.value)"
        style="width:60px;padding:0.3rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem;text-align:center">
      <span style="font-size:0.7rem;color:var(--coin)">🪙</span>
      <button class="btn btn-danger btn-sm" style="padding:0.2rem 0.4rem;font-size:0.7rem" onclick="adminRemoveStock(${i})">×</button>
    </div>`
    )
    .join("");

  const lastUpdatedStr = sm.lastUpdated
    ? new Date(sm.lastUpdated).toLocaleTimeString("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "없음";

  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem">
      <div style="font-size:0.78rem;color:var(--text-muted)">
        종목 ${sm.assets.length}개 · 마지막 갱신 ${lastUpdatedStr}
      </div>
    </div>

    ${assetsEditHtml}

    ${
      sm.assets.length < 6
        ? `<button class="btn btn-secondary btn-sm" onclick="adminAddStock()" style="margin-top:0.4rem">+ 종목 추가</button>`
        : ""
    }

    <div style="display:flex;align-items:center;gap:0.5rem;margin:0.75rem 0;padding:0.5rem 0.6rem;background:var(--surface2);border-radius:8px">
      <span style="font-size:0.78rem;color:var(--text-muted);flex:1">변동폭 (±%)</span>
      <input type="number" value="${Math.round(sm.volatility * 100)}" min="1" max="50"
        onchange="adminSetStockVolatility(this.value)"
        style="width:60px;padding:0.3rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem;text-align:center">
      <span style="font-size:0.78rem;color:var(--text-muted)">%</span>
    </div>

    <div style="display:flex;gap:0.5rem;margin-bottom:0.5rem">
      <button class="btn btn-accent btn-sm" style="flex:1" onclick="adminStockTick()">⚡ 시세 변동 1회</button>
      <button class="btn ${_stockAutoTimer ? "btn-danger" : "btn-secondary"} btn-sm" style="flex:1" onclick="adminToggleStockAuto()">
        ${_stockAutoTimer ? "⏹ 자동 중지" : "▶ 자동 시작"}
      </button>
    </div>
    <div style="font-size:0.7rem;color:var(--text-muted);text-align:center">
      자동 모드: ${STOCK_AUTO_INTERVAL_MS / 1000}초마다 시세 변동 (이 관리자 브라우저에서만 동작)
    </div>`;
}

async function adminStockTick() {
  const sm = getStockMarket();
  const vol = sm.volatility || DEFAULT_VOLATILITY;
  const newAssets = sm.assets.map((a) => {
    const delta = (Math.random() * 2 - 1) * vol;
    const newPrice = Math.max(1, Math.round(a.price * (1 + delta)));
    const hist = _stockHistoryOf(a).slice();
    hist.push(newPrice);
    while (hist.length > STOCK_HISTORY_LEN) hist.shift();
    return { ...a, prevPrice: a.price, price: newPrice, history: hist };
  });

  if (window._saveOverride) {
    store.stockMarket = {
      ...sm,
      assets: newAssets,
      lastUpdated: Date.now(),
    };
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderAdminStockPanel();
    renderStock();
    return;
  }
  try {
    await window._update(dbRef("store/stockMarket"), {
      assets: newAssets,
      lastUpdated: Date.now(),
    });
    if (typeof logAdminAction === "function")
      await logAdminAction("stock_tick", `시세 갱신 (${newAssets.length}종목)`);
  } catch (e) {
    toast("시세 갱신 실패", "error");
  }
}

function adminToggleStockAuto() {
  if (_stockAutoTimer) {
    clearInterval(_stockAutoTimer);
    _stockAutoTimer = null;
    toast("자동 시세 OFF", "");
  } else {
    _stockAutoTimer = setInterval(adminStockTick, STOCK_AUTO_INTERVAL_MS);
    toast(`자동 시세 ON (${STOCK_AUTO_INTERVAL_MS / 1000}초)`, "success");
  }
  renderAdminStockPanel();
}

async function adminEditStock(idx, field, val) {
  const sm = getStockMarket();
  const assets = [...sm.assets];
  if (!assets[idx]) return;
  if (field === "price") {
    const n = parseInt(val);
    if (isNaN(n) || n < 1) return;
    assets[idx] = {
      ...assets[idx],
      prevPrice: assets[idx].price,
      price: n,
      history: [..._stockHistoryOf(assets[idx]), n].slice(-STOCK_HISTORY_LEN),
    };
  } else {
    assets[idx][field] = val.trim() || (field === "emoji" ? "📈" : "?");
  }
  if (window._saveOverride) {
    store.stockMarket.assets = assets;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    return;
  }
  await window._set(dbRef("store/stockMarket/assets"), assets);
}

async function adminAddStock() {
  const sm = getStockMarket();
  if (sm.assets.length >= 6) {
    toast("최대 6종목", "error");
    return;
  }
  const newAsset = {
    id: "s" + Date.now(),
    name: "새 종목",
    emoji: "📈",
    price: 100,
    prevPrice: 100,
    history: [100],
  };
  const assets = [...sm.assets, newAsset];
  if (window._saveOverride) {
    store.stockMarket.assets = assets;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderAdminStockPanel();
    return;
  }
  await window._set(dbRef("store/stockMarket/assets"), assets);
}

async function adminRemoveStock(idx) {
  const sm = getStockMarket();
  if (sm.assets.length <= 1) {
    toast("최소 1종목 필요", "error");
    return;
  }
  const assets = sm.assets.filter((_, i) => i !== idx);
  if (window._saveOverride) {
    store.stockMarket.assets = assets;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderAdminStockPanel();
    return;
  }
  await window._set(dbRef("store/stockMarket/assets"), assets);
}

async function adminSetStockVolatility(val) {
  const n = parseInt(val);
  if (isNaN(n) || n < 1 || n > 50) return;
  if (window._saveOverride) {
    if (!store.stockMarket) store.stockMarket = {};
    store.stockMarket.volatility = n / 100;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`변동폭 ±${n}%`, "success");
    return;
  }
  await window._update(dbRef("store/stockMarket"), { volatility: n / 100 });
  toast(`변동폭 ±${n}%`, "success");
}
