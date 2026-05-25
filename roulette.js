// ============================
//  ROULETTE  —  사용자 주도 (입장료 50코인, 매회 즉시 결과)
// ============================
const ROULETTE_RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);
const ROULETTE_FEE = 50;
const ROULETTE_SPIN_MS = 4500;
const ROULETTE_HISTORY_MAX = 20;

function rouletteColor(n) {
  if (n === 0) return "green";
  return ROULETTE_RED.has(n) ? "red" : "black";
}

function rouletteWins(type, number, result) {
  if (result === 0) return type === "number" && number === 0;
  switch (type) {
    case "red": return rouletteColor(result) === "red";
    case "black": return rouletteColor(result) === "black";
    case "odd": return result % 2 === 1;
    case "even": return result % 2 === 0;
    case "low": return result >= 1 && result <= 18;
    case "high": return result >= 19 && result <= 36;
    case "number": return number === result;
  }
  return false;
}

// 입장료 50코인 기준 페이아웃
function roulettePayout(type) {
  return type === "number" ? ROULETTE_FEE * 36 : ROULETTE_FEE * 2;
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

// 클라이언트 상태
let rouletteSelectedType = null;
let rouletteSelectedNumber = null;
let _roulettePending = false;
let _rouletteLastResult = null; // { result, type, number, won, win, ts }

function getRoulette() {
  return store.roulette || { history: [] };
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
  const myCoins = u.coins || 0;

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
        placeholder="0–36 (×36)"
        value="${rouletteSelectedNumber !== null && rouletteSelectedNumber !== undefined ? rouletteSelectedNumber : ""}"
        oninput="selectRouletteNumber(this.value)"
        style="border-color:${rouletteSelectedType === "number" ? "var(--accent2)" : "var(--border)"}">
      <span class="roul-number-hint">숫자 직접 ×36</span>
    </div>`;

  const selectionLabel = rouletteSelectedType
    ? `${ROULETTE_BET_LABELS[rouletteSelectedType]}${rouletteSelectedType === "number" && rouletteSelectedNumber !== null ? ` ${rouletteSelectedNumber}` : ""}`
    : "선택 없음";

  const canSpin =
    !_roulettePending &&
    myCoins >= ROULETTE_FEE &&
    rouletteSelectedType !== null &&
    (rouletteSelectedType !== "number" || rouletteSelectedNumber !== null);

  // 최근 결과 (내가 방금 돌린 것)
  const lastResult = _rouletteLastResult;
  const wheelHtml = lastResult
    ? `
    <div class="card" style="text-align:center;padding:1.5rem 1rem">
      <div class="roulette-wheel ${_roulettePending ? "spinning" : ""}">
        <div class="roulette-number" data-color="${rouletteColor(lastResult.result)}">${lastResult.result}</div>
      </div>
      <div style="margin-top:0.6rem;font-size:0.85rem;font-weight:800;
        color:${lastResult.won ? "var(--accent3)" : "#e63946"}">
        ${_roulettePending
          ? "🌀 스핀 중..."
          : lastResult.won
            ? `🎉 당첨! +${lastResult.win}🪙`
            : `💸 꽝 (-${ROULETTE_FEE}🪙)`}
      </div>
    </div>`
    : "";

  document.getElementById("roulette-content").innerHTML = `
    <div class="card" style="display:flex;align-items:center;justify-content:space-between">
      <div>
        <div style="font-size:0.8rem;color:var(--text-muted)">내 잔여 코인</div>
        <div style="font-family:'Jua',sans-serif;font-size:2rem;color:var(--coin)">🪙 ${myCoins}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:0.72rem;color:var(--text-muted)">입장료</div>
        <div style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--accent2)">🪙 ${ROULETTE_FEE}</div>
        <div style="font-size:0.68rem;color:var(--text-muted);margin-top:0.1rem">/ 1회</div>
      </div>
    </div>

    ${wheelHtml}

    <div class="card">
      <div class="card-title">🎯 베팅 옵션</div>
      <div class="roul-opt-grid">${typeBtns}</div>
      ${numberPicker}
      <div class="divider"></div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.4rem">
        선택: <b style="color:var(--text)">${selectionLabel}</b>
      </div>
      <button class="btn btn-primary" style="width:100%"
        ${canSpin ? "" : "disabled"}
        onclick="spinRoulette()">
        🎡 스핀 (-${ROULETTE_FEE}🪙)
      </button>
      ${myCoins < ROULETTE_FEE
        ? `<div style="font-size:0.72rem;color:#e63946;text-align:center;margin-top:0.4rem">코인이 부족합니다 (입장료 ${ROULETTE_FEE}🪙 필요)</div>`
        : ""}
    </div>

    <div class="card">
      <div class="card-title">📜 최근 결과 (전체)</div>
      ${renderRouletteHistory(r)}
    </div>`;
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
        <div class="roul-history-chip" data-color="${rouletteColor(h.result)}"
          title="${escHtml(h.nick || "?")} · ${ROULETTE_BET_LABELS[h.type] || ""}${h.type === "number" ? ` ${h.number}` : ""}${h.win ? ` · +${h.win}` : ""}">
          ${h.result}
        </div>`,
        )
        .join("")}
    </div>`;
}

// ============================
//  유저 액션
// ============================
function selectRouletteType(type) {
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
  renderRoulette();
}

async function spinRoulette() {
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
  const u = store.users[currentUser];
  if (!u || (u.coins || 0) < ROULETTE_FEE) {
    toast(`코인 부족 (입장료 ${ROULETTE_FEE}🪙)`, "error");
    return;
  }

  const type = rouletteSelectedType;
  const number = type === "number" ? rouletteSelectedNumber : null;
  const result = Math.floor(Math.random() * 37);
  const won = rouletteWins(type, number, result);
  const winAmount = won ? roulettePayout(type) : 0;
  const netDelta = -ROULETTE_FEE + winAmount;

  _roulettePending = true;
  _rouletteLastResult = {
    result, type, number, won, win: winAmount, ts: Date.now(),
  };
  renderRoulette(); // 즉시 스핀 애니메이션 표시

  try {
    if (window._saveOverride) {
      u.coins = Math.max(0, (u.coins || 0) + netDelta);
      const r = (store.roulette = store.roulette || { history: [] });
      const hist = Array.isArray(r.history) ? r.history : [];
      hist.push({
        result, type, number, win: winAmount,
        nick: currentNick, ts: Date.now(),
      });
      r.history = hist.slice(-ROULETTE_HISTORY_MAX);
      localStorage.setItem("snackbet_store", JSON.stringify(store));
    } else {
      const tx = await window._runTransaction(
        dbRef("store/users/" + currentUser),
        (data) => {
          if (!data) return;
          if ((data.coins || 0) < ROULETTE_FEE) return; // 코인 부족 abort
          data.coins = Math.max(0, (data.coins || 0) + netDelta);
          return data;
        },
      );
      if (!tx.committed) {
        _roulettePending = false;
        _rouletteLastResult = null;
        toast("코인 부족", "error");
        renderRoulette();
        return;
      }
      // 글로벌 히스토리 추가 (best effort, 실패해도 유저 정산은 유지)
      try {
        await window._runTransaction(dbRef("store/roulette"), (data) => {
          if (!data) data = { history: [] };
          const hist = Array.isArray(data.history)
            ? data.history
            : Object.values(data.history || {});
          hist.push({
            result, type, number, win: winAmount,
            nick: currentNick || "?", ts: Date.now(),
          });
          data.history = hist.slice(-ROULETTE_HISTORY_MAX);
          return data;
        });
      } catch (e) {
        console.warn("[roulette] history push failed:", e?.message);
      }
    }
  } catch (e) {
    _roulettePending = false;
    _rouletteLastResult = null;
    toast("스핀 실패: " + (e?.message || ""), "error");
    renderRoulette();
    return;
  }

  if (typeof markGamePlayed === 'function') markGamePlayed('roulette');

  // 결과 애니메이션 시간 대기 후 토스트 & 재렌더
  setTimeout(() => {
    _roulettePending = false;
    if (won) {
      toast(
        `${ROULETTE_BET_LABELS[type]}${type === "number" ? ` ${number}` : ""} 적중! +${winAmount}🪙`,
        "success",
      );
    } else {
      toast(`${result} — 꽝`, "");
    }
    renderRoulette();
  }, ROULETTE_SPIN_MS);
}

// ============================
//  관리자 룰렛 패널 — 사용자 주도 모드 안내
// ============================
function renderAdminRoulettePanel() {
  const el = document.getElementById("admin-roulette-panel");
  if (!el) return;
  const r = getRoulette();
  const hist = Array.isArray(r.history)
    ? r.history
    : Object.values(r.history || {});
  const recent = [...hist].reverse().slice(0, 6);

  el.innerHTML = `
    <div style="font-size:0.78rem;line-height:1.6;color:var(--text-muted);margin-bottom:0.5rem">
      🎡 룰렛은 <b style="color:var(--text)">사용자 주도</b> 모드입니다.<br>
      입장료 ${ROULETTE_FEE}🪙로 누구나 원하는 만큼 돌릴 수 있어요.<br>
      라운드·관리자 스핀 조작은 없습니다.
    </div>
    <div style="font-size:0.7rem;font-weight:800;color:var(--text-muted);
      margin:0.6rem 0 0.3rem;text-transform:uppercase;letter-spacing:0.05em">
      최근 스핀 (${hist.length}건)
    </div>
    ${
      recent.length
        ? `<div style="display:flex;flex-direction:column;gap:0.3rem">
          ${recent
            .map((h) => {
              const dt = new Date(h.ts || 0);
              const t = dt.toLocaleString("ko-KR", {
                month: "numeric", day: "numeric",
                hour: "2-digit", minute: "2-digit",
              });
              return `
              <div style="display:flex;align-items:center;gap:0.5rem;font-size:0.78rem">
                <span class="roul-history-chip" data-color="${rouletteColor(h.result)}"
                  style="width:28px;height:28px;font-size:0.75rem">${h.result}</span>
                <div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                  ${escHtml(h.nick || "?")} · ${ROULETTE_BET_LABELS[h.type] || "?"}${h.type === "number" ? ` ${h.number}` : ""}
                </div>
                <span style="color:${h.win ? "var(--accent3)" : "var(--text-muted)"};font-weight:800;font-size:0.75rem">
                  ${h.win ? `+${h.win}` : `-${ROULETTE_FEE}`}
                </span>
                <span style="color:var(--text-muted);font-size:0.68rem;min-width:70px;text-align:right">${t}</span>
              </div>`;
            })
            .join("")}
        </div>`
        : `<div style="color:var(--text-muted);font-size:0.78rem;text-align:center;padding:0.5rem">기록 없음</div>`
    }`;
}
