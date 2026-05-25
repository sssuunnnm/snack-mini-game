// ============================
//  RAFFLE (당첨자 뽑기)
// ============================
// 데이터 구조: raffles/{raffleId} = {
//   title, prize, entryCost, maxWinners,
//   status: 'open' | 'drawn' | 'cancelled',
//   createdAt, createdBy,
//   drawnAt, cancelledAt,
//   entries: { [uid]: { nick, ts } },
//   winners: [{ uid, nick }]
// }

let _rafflesUnsub = null;
window._raffles = {};

function startRafflesSync() {
  if (_rafflesUnsub) return;
  if (window._saveOverride) {
    const saved = JSON.parse(localStorage.getItem("snackbet_raffles") || "null");
    window._raffles = saved || {};
    renderRaffleViewsIfActive();
    return;
  }
  _rafflesUnsub = window._onValue(dbRef("raffles"), (snap) => {
    window._raffles = snap.val() || {};
    renderRaffleViewsIfActive();
  });
}

function renderRaffleViewsIfActive() {
  const active = document.querySelector(".page.active");
  if (!active) return;
  if (active.id === "page-raffle") renderRaffle();
  if (active.id === "page-admin" && typeof renderAdminRafflePanel === "function") {
    renderAdminRafflePanel();
  }
}

function getRafflesSorted() {
  const list = Object.entries(window._raffles || {}).map(([id, r]) => ({
    id,
    ...r,
  }));
  // open 먼저, 그 다음 최신 순
  list.sort((a, b) => {
    if (a.status === "open" && b.status !== "open") return -1;
    if (b.status === "open" && a.status !== "open") return 1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
  return list;
}

// ============================
//  유저 페이지
// ============================
function renderRaffle() {
  const page = document.getElementById("page-raffle");
  if (!page || !page.classList.contains("active")) return;

  const u = store.users[currentUser];
  if (!u) return;

  const list = getRafflesSorted();
  const myCoins = u.coins || 0;

  const header = `
    <div class="card" style="display:flex;align-items:center;justify-content:space-between">
      <div>
        <div style="font-size:0.8rem;color:var(--text-muted)">내 잔여 코인</div>
        <div style="font-family:'Jua',sans-serif;font-size:2rem;color:var(--coin)">🪙 ${myCoins}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:0.72rem;color:var(--text-muted)">진행 중</div>
        <div style="font-family:'Jua',sans-serif;font-size:1.4rem;color:var(--accent3)">
          ${list.filter((r) => r.status === "open").length}건
        </div>
      </div>
    </div>`;

  const emptyHtml = `
    <div class="card" style="text-align:center;color:var(--text-muted);font-size:0.85rem;padding:2rem 1rem">
      🎁 진행 중인 추첨이 없어요<br>
      <span style="font-size:0.75rem">관리자가 생성하면 이곳에 표시됩니다</span>
    </div>`;

  const itemsHtml = list.map((r) => raffleCardHtml(r, u)).join("");

  document.getElementById("raffle-content").innerHTML =
    header + (list.length ? itemsHtml : emptyHtml);
}

function raffleCardHtml(r, u) {
  const entries = r.entries || {};
  const entryCount = Object.keys(entries).length;
  const joined = !!entries[currentUser];
  const isOpen = r.status === "open";
  const isDrawn = r.status === "drawn";
  const isCancelled = r.status === "cancelled";
  const wonByMe = (r.winners || []).some((w) => w.uid === currentUser);

  const statusBadge = isOpen
    ? `<span style="font-size:0.7rem;font-weight:800;padding:0.2rem 0.55rem;border-radius:20px;
        background:rgba(6,214,160,0.15);color:var(--accent3)">● 모집 중</span>`
    : isDrawn
      ? `<span style="font-size:0.7rem;font-weight:800;padding:0.2rem 0.55rem;border-radius:20px;
          background:rgba(255,209,102,0.15);color:var(--accent2)">🎉 추첨 완료</span>`
      : `<span style="font-size:0.7rem;font-weight:800;padding:0.2rem 0.55rem;border-radius:20px;
          background:rgba(255,255,255,0.06);color:var(--text-muted)">취소됨</span>`;

  let actionHtml = "";
  if (isOpen) {
    if (joined) {
      actionHtml = `
        <div style="text-align:center;padding:0.5rem;background:rgba(6,214,160,0.08);
          border:1px solid rgba(6,214,160,0.25);border-radius:8px;
          color:var(--accent3);font-weight:800;font-size:0.85rem">
          ✅ 참여 완료 (총 ${entryCount}명)
        </div>`;
    } else {
      const canAfford = (u.coins || 0) >= (r.entryCost || 0);
      actionHtml = `
        <button class="btn btn-primary" onclick="joinRaffle('${r.id}')"
          ${canAfford ? "" : "disabled"}>
          🎁 응모하기 ${r.entryCost ? `(${r.entryCost}🪙)` : "(무료)"}
        </button>
        ${!canAfford ? `<div style="font-size:0.72rem;color:#e63946;text-align:center;margin-top:0.4rem">코인 부족</div>` : ""}`;
    }
  }

  const winnersHtml =
    isDrawn && (r.winners || []).length
      ? `
      <div style="margin-top:0.6rem;padding:0.6rem;background:var(--surface2);border-radius:8px">
        <div style="font-size:0.7rem;font-weight:800;color:var(--text-muted);
          text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.4rem">
          🏆 당첨자 ${r.winners.length}명
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.35rem">
          ${r.winners
            .map(
              (w) => `
            <span class="raffle-winner-chip ${w.uid === currentUser ? "mine" : ""}">
              ${w.uid === currentUser ? "⭐ " : "🎉 "}${escHtml(w.nick || "?")}
            </span>`,
            )
            .join("")}
        </div>
        ${wonByMe ? `<div style="text-align:center;margin-top:0.5rem;font-weight:800;color:var(--accent2);font-size:0.9rem">🎊 축하합니다! 당첨되셨어요!</div>` : ""}
      </div>`
      : "";

  return `
    <div class="card raffle-card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.4rem">
        <div style="font-family:'Jua',sans-serif;font-size:1.1rem">🎁 ${escHtml(r.title || "")}</div>
        ${statusBadge}
      </div>
      <div style="font-size:0.85rem;color:var(--text);margin-bottom:0.5rem;line-height:1.5">
        🎀 <b style="color:var(--accent2)">${escHtml(r.prize || "")}</b>
      </div>
      <div style="display:flex;gap:0.5rem;margin-bottom:0.6rem">
        <div class="stat-box" style="flex:1">
          <div class="stat-val" style="color:var(--coin)">${r.entryCost || 0}</div>
          <div class="stat-label">참가비 🪙</div>
        </div>
        <div class="stat-box" style="flex:1">
          <div class="stat-val">${entryCount}</div>
          <div class="stat-label">응모 수</div>
        </div>
        <div class="stat-box" style="flex:1">
          <div class="stat-val" style="color:var(--accent3)">${r.maxWinners || 1}</div>
          <div class="stat-label">당첨 수</div>
        </div>
      </div>
      ${actionHtml}
      ${winnersHtml}
    </div>`;
}

// ============================
//  유저 액션 — 응모
// ============================
async function joinRaffle(raffleId) {
  const r = window._raffles?.[raffleId];
  if (!r) return toast("추첨을 찾을 수 없어요", "error");
  if (r.status !== "open") return toast("응모 마감", "error");
  if ((r.entries || {})[currentUser]) return toast("이미 응모했어요", "");

  const cost = r.entryCost || 0;
  const u = store.users[currentUser];
  if (!u) return;
  if ((u.coins || 0) < cost) return toast("코인 부족", "error");

  const nick = u.nick || currentNick || "?";

  // Fallback 모드
  if (window._saveOverride) {
    const raffles = window._raffles || {};
    const cur = raffles[raffleId];
    if (!cur || cur.status !== "open") return toast("응모 마감", "error");
    if (!cur.entries) cur.entries = {};
    if (cur.entries[currentUser]) return toast("이미 응모했어요", "");
    cur.entries[currentUser] = { nick, ts: Date.now() };
    u.coins = (u.coins || 0) - cost;
    localStorage.setItem("snackbet_raffles", JSON.stringify(raffles));
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`🎁 응모 완료!`, "success");
    renderRaffle();
    return;
  }

  try {
    // ① 코인 차감 (트랜잭션)
    if (cost > 0) {
      const tx = await window._runTransaction(
        dbRef("store/users/" + currentUser),
        (data) => {
          if (!data) return;
          if ((data.coins || 0) < cost) return;
          data.coins = (data.coins || 0) - cost;
          return data;
        },
      );
      if (!tx.committed) return toast("코인 부족", "error");
    }

    // ② entries에 추가 (이미 있으면 환불 트랜잭션 — 동시성 보호)
    const entryTx = await window._runTransaction(
      dbRef(`raffles/${raffleId}`),
      (data) => {
        if (!data) return;
        if (data.status !== "open") return;
        if (!data.entries) data.entries = {};
        if (data.entries[currentUser]) return; // 중복 응모 차단
        data.entries[currentUser] = { nick, ts: Date.now() };
        return data;
      },
    );
    if (!entryTx.committed) {
      // 응모 실패 → 코인 환불
      if (cost > 0) {
        await window._runTransaction(
          dbRef("store/users/" + currentUser),
          (data) => {
            if (!data) return;
            data.coins = (data.coins || 0) + cost;
            return data;
          },
        );
      }
      return toast("응모 실패 (마감되었거나 중복 응모)", "error");
    }
    toast(`🎁 응모 완료!`, "success");
  } catch (e) {
    toast("응모 실패: " + (e.message || ""), "error");
  }
}

// ============================
//  관리자 — 추첨 생성/추첨/취소
// ============================
function renderAdminRafflePanel() {
  const el = document.getElementById("admin-raffle-panel");
  if (!el) return;

  const list = getRafflesSorted();

  const createForm = `
    <div style="padding:0.6rem;background:var(--surface2);border-radius:8px;margin-bottom:0.6rem">
      <div style="font-size:0.78rem;font-weight:800;margin-bottom:0.5rem">➕ 새 추첨 만들기</div>
      <div class="input-group" style="margin-bottom:0.4rem">
        <input id="raffle-new-title" placeholder="제목 (예: 치킨 추첨)" maxlength="40">
      </div>
      <div class="input-group" style="margin-bottom:0.4rem">
        <input id="raffle-new-prize" placeholder="상품 설명 (예: 교촌 허니콤보 1마리)" maxlength="60">
      </div>
      <div style="display:flex;gap:0.4rem;margin-bottom:0.5rem">
        <div style="flex:1">
          <label style="font-size:0.7rem;color:var(--text-muted);display:block;margin-bottom:0.2rem">참가비 (🪙)</label>
          <input id="raffle-new-cost" type="number" min="0" value="0"
            style="width:100%;padding:0.4rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem">
        </div>
        <div style="flex:1">
          <label style="font-size:0.7rem;color:var(--text-muted);display:block;margin-bottom:0.2rem">당첨자 수</label>
          <input id="raffle-new-winners" type="number" min="1" value="1"
            style="width:100%;padding:0.4rem;background:var(--surface);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.85rem">
        </div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="adminCreateRaffle()" style="width:100%">
        🎁 추첨 생성
      </button>
    </div>`;

  const listHtml = list.length
    ? list.map((r) => adminRaffleRowHtml(r)).join("")
    : '<div style="color:var(--text-muted);font-size:0.78rem;text-align:center;padding:0.5rem">아직 추첨이 없어요</div>';

  el.innerHTML = createForm + listHtml;
}

function adminRaffleRowHtml(r) {
  const entryCount = Object.keys(r.entries || {}).length;
  const isOpen = r.status === "open";
  const isDrawn = r.status === "drawn";

  let actions = "";
  if (isOpen) {
    const canDraw = entryCount >= 1;
    actions = `
      <button class="btn btn-accent btn-sm" onclick="adminDrawRaffle('${r.id}')" ${canDraw ? "" : "disabled"}>
        🎲 추첨하기
      </button>
      <button class="btn btn-danger btn-sm" onclick="adminCancelRaffle('${r.id}')">
        🗑️ 취소
      </button>`;
  } else {
    actions = `<button class="btn btn-secondary btn-sm" onclick="adminDeleteRaffle('${r.id}')">삭제</button>`;
  }

  const statusLabel = isOpen
    ? `<span style="color:var(--accent3)">● 모집 중</span>`
    : isDrawn
      ? `<span style="color:var(--accent2)">🎉 추첨 완료</span>`
      : `<span style="color:var(--text-muted)">취소됨</span>`;

  const winnersLine =
    isDrawn && r.winners?.length
      ? `<div style="font-size:0.75rem;color:var(--accent2);margin-top:0.3rem">
          🏆 ${r.winners.map((w) => escHtml(w.nick)).join(", ")}
        </div>`
      : "";

  return `
    <div style="padding:0.6rem;background:var(--surface2);border-radius:8px;margin-bottom:0.5rem">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;margin-bottom:0.3rem">
        <div style="font-weight:800;font-size:0.9rem;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
          ${escHtml(r.title || "")}
        </div>
        <div style="font-size:0.7rem;font-weight:800">${statusLabel}</div>
      </div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.3rem">
        🎀 ${escHtml(r.prize || "")}
      </div>
      <div style="display:flex;gap:0.6rem;font-size:0.72rem;color:var(--text-muted);margin-bottom:0.4rem">
        <span>참가비 <b style="color:var(--coin)">${r.entryCost || 0}🪙</b></span>
        <span>응모 <b style="color:var(--text)">${entryCount}명</b></span>
        <span>당첨 <b style="color:var(--accent3)">${r.maxWinners || 1}명</b></span>
      </div>
      ${winnersLine}
      <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.4rem">${actions}</div>
    </div>`;
}

async function adminCreateRaffle() {
  const title = (document.getElementById("raffle-new-title")?.value || "").trim();
  const prize = (document.getElementById("raffle-new-prize")?.value || "").trim();
  const cost = parseInt(document.getElementById("raffle-new-cost")?.value || "0");
  const maxWinners = parseInt(
    document.getElementById("raffle-new-winners")?.value || "1",
  );

  if (!title) return toast("제목을 입력하세요", "error");
  if (!prize) return toast("상품을 입력하세요", "error");
  if (isNaN(cost) || cost < 0) return toast("참가비가 잘못됨", "error");
  if (isNaN(maxWinners) || maxWinners < 1)
    return toast("당첨자 수는 1 이상", "error");

  const adminId =
    typeof getAdminId === "function" ? getAdminId() : "admin";

  const data = {
    title,
    prize,
    entryCost: cost,
    maxWinners,
    status: "open",
    createdAt: Date.now(),
    createdBy: adminId,
    entries: {},
    winners: [],
  };

  if (window._saveOverride) {
    const id = "raffle_" + Date.now();
    window._raffles[id] = data;
    localStorage.setItem("snackbet_raffles", JSON.stringify(window._raffles));
    toast(`🎁 추첨 생성: ${title}`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("raffle_create", `${title} (당첨 ${maxWinners}명, 참가비 ${cost}🪙)`);
    renderAdminRafflePanel();
    renderRaffleViewsIfActive();
    return;
  }

  try {
    const id =
      "raffle_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    await window._set(dbRef(`raffles/${id}`), data);
    toast(`🎁 추첨 생성: ${title}`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction(
        "raffle_create",
        `${title} (당첨 ${maxWinners}명, 참가비 ${cost}🪙)`,
      );
    document.getElementById("raffle-new-title").value = "";
    document.getElementById("raffle-new-prize").value = "";
  } catch (e) {
    toast("생성 실패: " + (e.message || ""), "error");
  }
}

async function adminDrawRaffle(raffleId) {
  const r = window._raffles?.[raffleId];
  if (!r) return;
  if (r.status !== "open") return;
  if (!confirm(`"${r.title}" 추첨을 진행할까요?\n응모 ${Object.keys(r.entries || {}).length}명 중 ${r.maxWinners || 1}명 추첨`))
    return;

  const performDraw = (data) => {
    const entryUids = Object.keys(data.entries || {});
    const n = Math.min(data.maxWinners || 1, entryUids.length);
    // Fisher-Yates 셔플 후 앞에서 n개
    const shuffled = [...entryUids];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const winners = shuffled.slice(0, n).map((uid) => ({
      uid,
      nick: data.entries[uid]?.nick || "?",
    }));
    data.status = "drawn";
    data.drawnAt = Date.now();
    data.winners = winners;
    return { data, winners };
  };

  if (window._saveOverride) {
    const cur = window._raffles[raffleId];
    if (!cur || cur.status !== "open") return;
    const { winners } = performDraw(cur);
    localStorage.setItem("snackbet_raffles", JSON.stringify(window._raffles));
    toast(`🎉 추첨 완료! 당첨자 ${winners.length}명`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction(
        "raffle_draw",
        `${cur.title} → 당첨: ${winners.map((w) => w.nick).join(", ")}`,
      );
    renderAdminRafflePanel();
    renderRaffleViewsIfActive();
    return;
  }

  try {
    let winners = [];
    const tx = await window._runTransaction(
      dbRef(`raffles/${raffleId}`),
      (data) => {
        if (!data) return;
        if (data.status !== "open") return;
        const result = performDraw(data);
        winners = result.winners;
        return result.data;
      },
    );
    if (!tx.committed) return toast("추첨 실패 (이미 처리됨)", "error");
    toast(`🎉 추첨 완료! 당첨자 ${winners.length}명`, "success");
    if (typeof logAdminAction === "function")
      await logAdminAction(
        "raffle_draw",
        `${r.title} → 당첨: ${winners.map((w) => w.nick).join(", ")}`,
      );
  } catch (e) {
    toast("추첨 실패: " + (e.message || ""), "error");
  }
}

async function adminCancelRaffle(raffleId) {
  const r = window._raffles?.[raffleId];
  if (!r) return;
  if (r.status !== "open") return;
  const entries = r.entries || {};
  const entryCount = Object.keys(entries).length;
  const cost = r.entryCost || 0;
  if (
    !confirm(
      `"${r.title}" 추첨을 취소할까요?\n${cost > 0 ? `응모자 ${entryCount}명에게 ${cost}🪙씩 환불됩니다.` : "환불 없음 (무료 추첨)"}`,
    )
  )
    return;

  if (window._saveOverride) {
    if (cost > 0) {
      Object.keys(entries).forEach((uid) => {
        const u = store.users[uid];
        if (u) u.coins = (u.coins || 0) + cost;
      });
      localStorage.setItem("snackbet_store", JSON.stringify(store));
    }
    window._raffles[raffleId].status = "cancelled";
    window._raffles[raffleId].cancelledAt = Date.now();
    localStorage.setItem("snackbet_raffles", JSON.stringify(window._raffles));
    toast("🗑️ 추첨 취소 + 환불 완료", "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("raffle_cancel", `${r.title} 취소 (응모 ${entryCount}명 환불)`);
    renderAdminRafflePanel();
    renderRaffleViewsIfActive();
    return;
  }

  try {
    // ① 상태 변경 트랜잭션 (멱등성)
    const tx = await window._runTransaction(
      dbRef(`raffles/${raffleId}`),
      (data) => {
        if (!data) return;
        if (data.status !== "open") return;
        data.status = "cancelled";
        data.cancelledAt = Date.now();
        return data;
      },
    );
    if (!tx.committed) return toast("이미 처리됨", "error");

    // ② 응모자 환불
    if (cost > 0) {
      for (const uid of Object.keys(entries)) {
        try {
          await window._runTransaction(
            dbRef("store/users/" + uid),
            (data) => {
              if (!data) return;
              data.coins = (data.coins || 0) + cost;
              return data;
            },
          );
        } catch (e) {
          console.warn("[raffle] 환불 실패:", uid, e?.message);
        }
      }
    }
    toast("🗑️ 추첨 취소 + 환불 완료", "success");
    if (typeof logAdminAction === "function")
      await logAdminAction(
        "raffle_cancel",
        `${r.title} 취소 (응모 ${entryCount}명 환불)`,
      );
  } catch (e) {
    toast("취소 실패: " + (e.message || ""), "error");
  }
}

async function adminDeleteRaffle(raffleId) {
  const r = window._raffles?.[raffleId];
  if (!r) return;
  if (r.status === "open")
    return toast("진행 중인 추첨은 먼저 취소하세요", "error");
  if (!confirm(`"${r.title}" 기록을 영구 삭제할까요?`)) return;

  if (window._saveOverride) {
    delete window._raffles[raffleId];
    localStorage.setItem("snackbet_raffles", JSON.stringify(window._raffles));
    toast("삭제됨", "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("raffle_delete", `${r.title} 삭제`);
    renderAdminRafflePanel();
    return;
  }

  try {
    await window._set(dbRef(`raffles/${raffleId}`), null);
    toast("삭제됨", "success");
    if (typeof logAdminAction === "function")
      await logAdminAction("raffle_delete", `${r.title} 삭제`);
  } catch (e) {
    toast("삭제 실패", "error");
  }
}
