// ============================
//  STOCK / COIN MARKET
// ============================
const STOCK_HISTORY_LEN = 10;
const DEFAULT_VOLATILITY = 0.15; // ±15%
const STOCK_AUTO_INTERVAL_MS = 30_000; // 30초
const STOCK_DELIST_STREAK = 3; // 가격 1로 연속 N틱 → 상장폐지
const STOCK_DELIST_HISTORY_LEN = 5; // 최근 폐지 기록 최대 보관 개수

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
let _stockLastNotifiedDelistTs = null;
let _stockNotifyInitialized = false;

// 상장폐지 알림 (페이지 활성 여부와 무관하게 toast)
function notifyStockDelistIfNew() {
  if (!currentUser) return;
  const sm = store.stockMarket || {};
  const delistings = Array.isArray(sm.delistings)
    ? sm.delistings
    : Object.values(sm.delistings || {});
  if (!delistings.length) {
    _stockNotifyInitialized = true;
    return;
  }
  const sorted = [...delistings].sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const latestTs = sorted[sorted.length - 1].ts || 0;
  if (!_stockNotifyInitialized) {
    _stockNotifyInitialized = true;
    _stockLastNotifiedDelistTs = latestTs;
    return;
  }
  const newEvents = sorted.filter(
    (d) => (d.ts || 0) > (_stockLastNotifiedDelistTs || 0),
  );
  if (!newEvents.length) return;
  _stockLastNotifiedDelistTs = latestTs;
  for (const d of newEvents) {
    const refund = d.refunds?.[currentUser];
    if (refund > 0) {
      toast(`📉 ${d.name} 상장폐지 — ${refund}🪙 환불`, "error");
    } else if (refund === 0) {
      toast(`📉 ${d.name} 상장폐지 — 환불 없음`, "error");
    } else {
      toast(`📉 ${d.name} 상장폐지`, "");
    }
  }
}

function getStockMarket() {
  const sm = store.stockMarket || {};
  const assets = sm.assets
    ? Array.isArray(sm.assets)
      ? sm.assets
      : Object.values(sm.assets)
    : DEFAULT_STOCKS.map((x) => ({ ...x, history: [...x.history] }));
  const delistings = sm.delistings
    ? Array.isArray(sm.delistings)
      ? sm.delistings
      : Object.values(sm.delistings)
    : [];
  return {
    assets,
    lastUpdated: sm.lastUpdated || null,
    volatility: sm.volatility || DEFAULT_VOLATILITY,
    delistings,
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
  // 선택된 종목이 상폐로 사라졌으면 해제
  if (_stockSelectedAsset && !sm.assets.find((a) => a.id === _stockSelectedAsset)) {
    _stockSelectedAsset = null;
  }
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
      const lowStreak = a.lowStreak || 0;
      const lowWarn =
        lowStreak >= 1
          ? `<div style="font-size:0.65rem;color:#e63946;font-weight:800;margin-top:0.25rem;text-align:center">
              ⚠️ 상장폐지 위험 (${lowStreak}/${STOCK_DELIST_STREAK}틱)
            </div>`
          : "";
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
        ${lowWarn}
      </div>`;
    })
    .join("");

  // 최근 상장폐지 기록 (최대 3건)
  const delistedHtml = sm.delistings && sm.delistings.length
    ? `
    <div class="card" style="border-left:3px solid #e63946">
      <div class="card-title" style="color:#e63946">📉 최근 상장폐지</div>
      ${[...sm.delistings]
        .sort((a, b) => (b.ts || 0) - (a.ts || 0))
        .slice(0, 3)
        .map((d) => {
          const refund = d.refunds?.[currentUser];
          const ago = d.ts ? Math.round((Date.now() - d.ts) / 60000) : 0;
          return `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0.4rem 0;border-bottom:1px solid var(--border);font-size:0.82rem">
          <div>
            <div style="font-weight:800">${escHtml(d.emoji || "📉")} ${escHtml(d.name || "?")}</div>
            <div style="font-size:0.7rem;color:var(--text-muted)">${ago}분 전 · 마지막가 ${d.lastPrice}🪙</div>
          </div>
          ${refund != null
            ? `<div style="font-size:0.78rem;font-weight:800;color:${refund > 0 ? "var(--accent3)" : "var(--text-muted)"}">${refund > 0 ? "+" : ""}${refund}🪙 환불</div>`
            : `<div style="font-size:0.72rem;color:var(--text-muted)">보유 없음</div>`}
        </div>`;
        })
        .join("")}
    </div>`
    : "";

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

    ${delistedHtml}

    <div class="card" style="font-size:0.72rem;color:var(--text-muted);line-height:1.6">
      💡 시세는 관리자가 틱을 실행할 때마다 ±${Math.round(sm.volatility * 100)}% 범위에서 변동합니다<br>
      📊 차트는 최근 ${STOCK_HISTORY_LEN}개 시세 추이 (스파크라인)<br>
      ⚠️ 가격이 1코인으로 ${STOCK_DELIST_STREAK}틱 연속 유지되면 상장폐지 (보유자: 마지막가 × 50% 환불)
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
    if (typeof markGamePlayed === 'function') markGamePlayed('stock');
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

  // 1단계: 가격 갱신 + 폐지 후보 식별
  const survivors = [];
  const toDelist = [];
  for (const a of sm.assets) {
    const delta = (Math.random() * 2 - 1) * vol;
    let newPrice = Math.round(a.price * (1 + delta));
    // 저가 라운딩 트랩 탈출: price ≤ 5 일 때 additive 지터(-2 ~ +2) 추가
    // (예: 1 × 1.15 → round → 1 에 영구 갇히는 문제 해결)
    if (a.price <= 5) {
      newPrice += Math.round((Math.random() * 2 - 1) * 2);
    }
    newPrice = Math.max(1, newPrice);
    const lowStreak = newPrice === 1 ? (a.lowStreak || 0) + 1 : 0;
    const hist = _stockHistoryOf(a).slice();
    hist.push(newPrice);
    while (hist.length > STOCK_HISTORY_LEN) hist.shift();
    const updated = {
      ...a,
      prevPrice: a.price,
      price: newPrice,
      history: hist,
      lowStreak,
    };
    if (lowStreak >= STOCK_DELIST_STREAK) {
      toDelist.push(updated);
    } else {
      survivors.push(updated);
    }
  }

  // 2단계: 폐지 처리 — 보유자 환불 + 폐지 이벤트 기록
  const newDelistings = [];
  for (const d of toDelist) {
    const refunds = {};
    for (const uid of Object.keys(store.users || {})) {
      const u = store.users[uid];
      const pos = (u.stockPositions || {})[d.id];
      if (!pos || pos.qty <= 0) continue;
      const refund = Math.max(0, Math.round(pos.qty * d.price * 0.5));
      refunds[uid] = refund;
      if (window._saveOverride) {
        if (refund > 0) u.coins = (u.coins || 0) + refund;
        delete u.stockPositions[d.id];
      } else {
        try {
          await window._runTransaction(
            dbRef("store/users/" + uid),
            (data) => {
              if (!data) return;
              const p = (data.stockPositions || {})[d.id];
              if (!p) return; // 이미 처리됐거나 보유 안 함 → skip (멱등성)
              if (refund > 0) data.coins = (data.coins || 0) + refund;
              delete data.stockPositions[d.id];
              return data;
            },
          );
        } catch (e) {
          console.warn("[stock-delist] refund skipped:", uid, e?.message);
        }
      }
    }
    newDelistings.push({
      assetId: d.id,
      name: d.name,
      emoji: d.emoji,
      lastPrice: d.price,
      ts: Date.now(),
      refunds,
    });
  }

  const existingDelistings = sm.delistings || [];
  const allDelistings = [...existingDelistings, ...newDelistings].slice(
    -STOCK_DELIST_HISTORY_LEN,
  );

  if (window._saveOverride) {
    store.stockMarket = {
      ...sm,
      assets: survivors,
      lastUpdated: Date.now(),
      delistings: allDelistings,
    };
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderAdminStockPanel();
    renderStock();
    for (const d of newDelistings) {
      toast(`📉 ${d.name} 상장폐지`, "error");
      if (typeof logAdminAction === "function")
        await logAdminAction(
          "stock_delist",
          `${d.name} 상폐 (lastPrice ${d.lastPrice}, 환불 ${Object.keys(d.refunds).length}명)`,
        );
    }
    return;
  }
  try {
    await window._update(dbRef("store/stockMarket"), {
      assets: survivors,
      lastUpdated: Date.now(),
      delistings: allDelistings,
    });
    // 시세 변동(routine)은 로그 안 함. 상폐는 의미 있는 이벤트라 기록.
    for (const d of newDelistings) {
      if (typeof logAdminAction === "function")
        await logAdminAction(
          "stock_delist",
          `${d.name} 상폐 (lastPrice ${d.lastPrice}, 환불 ${Object.keys(d.refunds).length}명)`,
        );
    }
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
