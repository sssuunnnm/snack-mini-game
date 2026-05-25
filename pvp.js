// ============================
//  PvP 가위바위보 (코인 베팅, 관리자 승인형)
// ============================
// 상태: pending_b → pending_admin → active → done / cancelled
// store.pvp[matchId] = {
//   id, challenger, defender, amount,
//   status, createdAt,
//   choiceA, choiceB, result,
//   expireAt (선택 60초 제한)
// }

const PVP_CHOICE_TIMEOUT = 60; // 초
const PVP_MAX_OPEN = 3; // 한 유저가 동시에 코인을 잠글 수 있는 대결 수
let pvpChoiceTimer = null;

// 코인이 잠긴 채 진행 중인(=슬롯을 차지하는) 내 대결 수.
//  - 도전자: 신청 시점부터 코인이 잠기므로 pending_b 부터 카운트
//  - 수비자: 수락(pending_admin) 시점부터 코인이 잠기므로 그때부터 카운트
//    (아직 수락하지 않은 들어온 도전 pending_b 는 제외)
function _pvpOpenCommitCount(uid) {
  const map = store.pvp || {};
  let n = 0;
  for (const m of Object.values(map)) {
    if (
      m.challenger === uid &&
      (m.status === "pending_b" ||
        m.status === "pending_admin" ||
        m.status === "active")
    ) {
      n++;
    } else if (
      m.defender === uid &&
      (m.status === "pending_admin" || m.status === "active")
    ) {
      n++;
    }
  }
  return n;
}

const RPS_EMOJI = { scissors: "✂️", rock: "✊", paper: "🖐️" };
const RPS_LABEL = { scissors: "가위", rock: "바위", paper: "보" };

function rpsWinner(a, b) {
  if (a === b) return "draw";
  if (
    (a === "rock" && b === "scissors") ||
    (a === "scissors" && b === "paper") ||
    (a === "paper" && b === "rock")
  )
    return "a";
  return "b";
}

// ============================
//  렌더
// ============================
function renderPvp() {
  const u = store.users[currentUser];
  if (!u) return;

  const pvpMap = store.pvp || {};
  const myMatches = Object.values(pvpMap).filter(
    (m) => m.challenger === currentUser || m.defender === currentUser,
  );

  // 내 코인 + 닉네임
  document.getElementById("pvp-coin-display").textContent = `🪙 ${u.coins || 0}`;
  document.getElementById("pvp-nick-display").textContent = currentNick;

  // 도전 신청 폼 – 유저 목록 (uid를 value로, nick을 label로)
  const allUsers = Object.entries(store.users).filter(([uid]) => uid !== currentUser);
  const sel = document.getElementById("pvp-target-select");
  const prev = sel.value;
  sel.innerHTML =
    allUsers.map(([uid, usr]) => `<option value="${uid}">${usr.nick || uid}</option>`).join("") ||
    '<option value="">상대방 없음</option>';
  if (prev && allUsers.some(([uid]) => uid === prev)) sel.value = prev;

  // 동시 진행 대결 슬롯 표시 + 가득 차면 신청 버튼 비활성화
  const openCount = _pvpOpenCommitCount(currentUser);
  const full = openCount >= PVP_MAX_OPEN;
  const slotInfo = document.getElementById("pvp-slot-info");
  if (slotInfo) {
    slotInfo.innerHTML = `진행 중 <b style="color:${full ? "#e63946" : "var(--accent3)"}">${openCount}/${PVP_MAX_OPEN}</b>${full ? " · 슬롯이 가득 찼어요" : ""}<br>`;
  }
  const cBtn = document.getElementById("pvp-challenge-btn");
  if (cBtn) {
    cBtn.disabled = full;
    cBtn.style.opacity = full ? "0.5" : "1";
    cBtn.style.cursor = full ? "not-allowed" : "pointer";
  }

  // 내 대결 목록
  renderPvpList(myMatches);
}

function renderPvpList(matches) {
  const el = document.getElementById("pvp-match-list");
  if (!matches.length) {
    el.innerHTML =
      '<div style="color:var(--text-muted);font-size:0.85rem;text-align:center;padding:1.5rem 0">진행 중인 대결 없음</div>';
    return;
  }

  // 최신순 정렬
  const sorted = [...matches].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  el.innerHTML = sorted.map((m) => renderMatchCard(m)).join("");
}

function renderMatchCard(m) {
  const isChallenger = m.challenger === currentUser;
  const opponent = isChallenger ? m.defender : m.challenger;
  const myRole = isChallenger ? "a" : "b";

  let statusLabel = "";
  let actionHtml = "";

  if (m.status === "pending_b") {
    if (!isChallenger) {
      // 수락 대기 (수비자)
      statusLabel = `<span class="pvp-tag pvp-tag-wait">수락 대기</span>`;
      actionHtml = `
        <button class="btn btn-primary btn-sm" onclick="pvpAccept('${m.id}')">✅ 수락 (${m.amount}🪙 베팅)</button>
        <button class="btn btn-secondary btn-sm" style="margin-top:0.4rem" onclick="pvpReject('${m.id}')">❌ 거절</button>`;
    } else {
      statusLabel = `<span class="pvp-tag pvp-tag-wait">상대 수락 대기 중</span>`;
      actionHtml = `<button class="btn btn-secondary btn-sm" onclick="pvpCancel('${m.id}')">취소</button>`;
    }
  } else if (m.status === "pending_admin") {
    statusLabel = `<span class="pvp-tag pvp-tag-admin">관리자 승인 대기</span>`;
    actionHtml = `<div style="font-size:0.78rem;color:var(--text-muted)">관리자 승인 후 대결이 시작됩니다</div>`;
  } else if (m.status === "active") {
    const myChoice = myRole === "a" ? m.choiceA : m.choiceB;
    if (!myChoice) {
      statusLabel = `<span class="pvp-tag pvp-tag-active">선택 대기</span>`;
      // 제한시간 표시
      const remain = pvpRemainSec(m);
      const timerHtml =
        remain !== null
          ? `<div style="font-size:0.78rem;color:${remain <= 10 ? "#e63946" : "var(--text-muted)"};margin-bottom:0.5rem">⏱️ 남은 시간: ${remain}초</div>`
          : "";
      actionHtml = `
        ${timerHtml}
        <div style="display:flex;gap:0.4rem">
          <button class="btn pvp-rps-btn" onclick="pvpChoose('${m.id}','scissors')">✂️ 가위</button>
          <button class="btn pvp-rps-btn" onclick="pvpChoose('${m.id}','rock')">✊ 바위</button>
          <button class="btn pvp-rps-btn" onclick="pvpChoose('${m.id}','paper')">🖐️ 보</button>
        </div>`;
    } else {
      const oppChoice = myRole === "a" ? m.choiceB : m.choiceA;
      statusLabel = `<span class="pvp-tag pvp-tag-active">대결 중</span>`;
      actionHtml = `
        <div style="font-size:0.85rem;color:var(--accent3)">✅ ${RPS_EMOJI[myChoice]} ${RPS_LABEL[myChoice]} 선택 완료</div>
        ${oppChoice ? "" : '<div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.3rem">상대방 선택 대기 중...</div>'}`;
    }
  } else if (m.status === "done") {
    const won = m.result === "draw" ? null : m.result === myRole;
    const myChoice = myRole === "a" ? m.choiceA : m.choiceB;
    const oppChoice = myRole === "a" ? m.choiceB : m.choiceA;
    if (m.result === "draw") {
      statusLabel = `<span class="pvp-tag" style="background:rgba(167,169,190,0.2);color:var(--text-muted)">무승부</span>`;
      actionHtml = `<div style="font-size:0.85rem;color:var(--text-muted)">
        ${RPS_EMOJI[myChoice]} vs ${RPS_EMOJI[oppChoice]} — 코인 반환됨
      </div>`;
    } else if (won) {
      statusLabel = `<span class="pvp-tag pvp-tag-win">승리!</span>`;
      actionHtml = `<div style="font-size:0.85rem;color:var(--accent3)">
        ${RPS_EMOJI[myChoice]} vs ${RPS_EMOJI[oppChoice]} — +${m.amount * 2}🪙 획득!
      </div>`;
    } else {
      statusLabel = `<span class="pvp-tag pvp-tag-lose">패배</span>`;
      actionHtml = `<div style="font-size:0.85rem;color:#e63946">
        ${RPS_EMOJI[myChoice]} vs ${RPS_EMOJI[oppChoice]} — ${m.amount}🪙 손실
      </div>`;
    }
  } else if (m.status === "cancelled") {
    statusLabel = `<span class="pvp-tag" style="background:rgba(230,57,70,0.15);color:#e63946">취소됨</span>`;
    actionHtml = `<div style="font-size:0.78rem;color:var(--text-muted)">코인이 반환됐습니다</div>`;
  }

  const opponentNick = store.users[opponent]?.nick || opponent;
  return `
    <div class="pvp-match-card" id="pvp-card-${m.id}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.5rem">
        <div style="font-weight:800;font-size:0.92rem">${isChallenger ? "⚔️" : "🛡️"} vs ${opponentNick}</div>
        ${statusLabel}
      </div>
      <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.6rem">베팅 🪙 ${m.amount} × 2</div>
      ${actionHtml}
    </div>`;
}

function pvpRemainSec(m) {
  if (!m.activatedAt) return null;
  const elapsed = Math.floor((Date.now() - m.activatedAt) / 1000);
  return Math.max(0, PVP_CHOICE_TIMEOUT - elapsed);
}

// ============================
//  선택 타이머 (실시간 갱신)
// ============================
function checkPvpTurn() {
  if (pvpChoiceTimer) {
    clearInterval(pvpChoiceTimer);
    pvpChoiceTimer = null;
  }
  const pvpMap = store.pvp || {};
  const hasActive = Object.values(pvpMap).some(
    (m) =>
      m.status === "active" &&
      (m.challenger === currentUser || m.defender === currentUser),
  );
  if (!hasActive) return;

  pvpChoiceTimer = setInterval(() => {
    const page = document.getElementById("page-pvp");
    if (!page || !page.classList.contains("active")) {
      clearInterval(pvpChoiceTimer);
      pvpChoiceTimer = null;
      return;
    }
    // 타임아웃 처리
    const pvpMap2 = store.pvp || {};
    Object.values(pvpMap2).forEach((m) => {
      if (m.status !== "active") return;
      if (m.challenger !== currentUser && m.defender !== currentUser) return;
      const remain = pvpRemainSec(m);
      if (remain !== null && remain <= 0) {
        pvpHandleTimeout(m);
      }
    });
    renderPvp();
  }, 1000);
}

// ============================
//  내부 헬퍼
// ============================

// 코인 분배 (Firebase 전용) — match 트랜잭션 커밋 후 호출
async function _pvpDistributeCoins(m) {
  const winner = m.result;
  if (winner === "draw") {
    await window._runTransaction(dbRef("store/users/" + m.challenger), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + m.amount;
      return u;
    });
    await window._runTransaction(dbRef("store/users/" + m.defender), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + m.amount;
      return u;
    });
  } else if (winner === "a") {
    await window._runTransaction(dbRef("store/users/" + m.challenger), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + m.amount * 2;
      return u;
    });
  } else {
    await window._runTransaction(dbRef("store/users/" + m.defender), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + m.amount * 2;
      return u;
    });
  }
}

// localStorage 폴백 전용: 코인 분배 + 상태 변경 (직접 변경)
function pvpResolve(m) {
  const winner = rpsWinner(m.choiceA, m.choiceB);
  m.result = winner;
  m.status = "done";
  const userA = store.users[m.challenger];
  const userB = store.users[m.defender];
  if (winner === "draw") {
    if (userA) userA.coins = (userA.coins || 0) + m.amount;
    if (userB) userB.coins = (userB.coins || 0) + m.amount;
  } else if (winner === "a") {
    if (userA) userA.coins = (userA.coins || 0) + m.amount * 2;
  } else {
    if (userB) userB.coins = (userB.coins || 0) + m.amount * 2;
  }
}

// ============================
//  액션 함수
// ============================

// 도전 신청
async function pvpChallenge() {
  const target = document.getElementById("pvp-target-select").value;
  const amount = parseInt(document.getElementById("pvp-bet-amount").value);

  if (!target) { toast("상대방을 선택하세요", "error"); return; }
  if (!amount || amount <= 0) { toast("베팅 코인을 1개 이상 입력하세요", "error"); return; }
  if (_pvpOpenCommitCount(currentUser) >= PVP_MAX_OPEN) {
    toast(`동시에 진행할 수 있는 대결은 최대 ${PVP_MAX_OPEN}개예요`, "error");
    return;
  }

  const id = "pvp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
  const matchData = {
    id, challenger: currentUser, defender: target, amount,
    status: "pending_b", createdAt: Date.now(),
    choiceA: null, choiceB: null, result: null, activatedAt: null,
  };

  if (window._saveOverride) {
    const u = store.users[currentUser];
    if ((u.coins || 0) < amount) { toast("코인이 부족해요!", "error"); return; }
    u.coins = (u.coins || 0) - amount;
    if (!store.pvp) store.pvp = {};
    store.pvp[id] = matchData;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    document.getElementById("pvp-bet-amount").value = "";
    toast(`${store.users[target]?.nick || target}에게 도전 신청! 🪙${amount} 잠금`, "success");
    renderPvp();
    return;
  }

  // 코인 차감 트랜잭션
  const txResult = await window._runTransaction(
    dbRef("store/users/" + currentUser),
    (userData) => {
      if (!userData || (userData.coins || 0) < amount) return;
      userData.coins = (userData.coins || 0) - amount;
      return userData;
    },
  );
  if (!txResult.committed) { toast("코인이 부족해요!", "error"); return; }

  await window._set(dbRef("store/pvp/" + id), matchData);
  document.getElementById("pvp-bet-amount").value = "";
  toast(`${store.users[target]?.nick || target}에게 도전 신청! 🪙${amount} 잠금`, "success");
}

// 수락
async function pvpAccept(matchId) {
  const m = (store.pvp || {})[matchId];
  if (!m || m.status !== "pending_b") return;
  if (_pvpOpenCommitCount(currentUser) >= PVP_MAX_OPEN) {
    toast(`진행 중인 대결이 너무 많아요 (최대 ${PVP_MAX_OPEN}). 정리 후 수락하세요`, "error");
    return;
  }

  if (window._saveOverride) {
    const u = store.users[currentUser];
    if ((u.coins || 0) < m.amount) { toast("코인이 부족해요!", "error"); return; }
    u.coins = (u.coins || 0) - m.amount;
    m.status = "pending_admin";
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("수락 완료! 관리자 승인을 기다립니다", "success");
    renderPvp();
    return;
  }

  const txResult = await window._runTransaction(
    dbRef("store/users/" + currentUser),
    (userData) => {
      if (!userData || (userData.coins || 0) < m.amount) return;
      userData.coins = (userData.coins || 0) - m.amount;
      return userData;
    },
  );
  if (!txResult.committed) { toast("코인이 부족해요!", "error"); return; }

  await window._update(dbRef("store/pvp/" + matchId), { status: "pending_admin" });
  toast("수락 완료! 관리자 승인을 기다립니다", "success");
}

// 거절
async function pvpReject(matchId) {
  const m = (store.pvp || {})[matchId];
  if (!m || m.status !== "pending_b") return;

  if (window._saveOverride) {
    const challenger = store.users[m.challenger];
    if (challenger) challenger.coins = (challenger.coins || 0) + m.amount;
    m.status = "cancelled";
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("거절했습니다. 도전자 코인 반환됨", "success");
    renderPvp();
    return;
  }

  await window._update(dbRef("store/pvp/" + matchId), { status: "cancelled" });
  await window._runTransaction(dbRef("store/users/" + m.challenger), (u) => {
    if (!u) return;
    u.coins = (u.coins || 0) + m.amount;
    return u;
  });
  toast("거절했습니다. 도전자 코인 반환됨", "success");
}

// 취소 (도전자 본인)
async function pvpCancel(matchId) {
  const m = (store.pvp || {})[matchId];
  if (!m || m.status !== "pending_b") return;

  if (window._saveOverride) {
    const u = store.users[currentUser];
    u.coins = (u.coins || 0) + m.amount;
    m.status = "cancelled";
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("도전 취소. 코인 반환됨", "success");
    renderPvp();
    return;
  }

  await window._update(dbRef("store/pvp/" + matchId), { status: "cancelled" });
  await window._runTransaction(dbRef("store/users/" + currentUser), (u) => {
    if (!u) return;
    u.coins = (u.coins || 0) + m.amount;
    return u;
  });
  toast("도전 취소. 코인 반환됨", "success");
}

// 선택 (가위/바위/보)
async function pvpChoose(matchId, choice) {
  const m = (store.pvp || {})[matchId];
  if (!m || m.status !== "active") { toast("대결이 활성화되지 않았어요", "error"); return; }

  const remain = pvpRemainSec(m);
  if (remain !== null && remain <= 0) { toast("시간이 초과됐어요!", "error"); return; }

  const isChallenger = m.challenger === currentUser;
  const choiceField = isChallenger ? "choiceA" : "choiceB";

  if (window._saveOverride) {
    if (m[choiceField]) { toast("이미 선택했어요!", "error"); return; }
    m[choiceField] = choice;
    if (m.choiceA && m.choiceB) pvpResolve(m);
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`${RPS_EMOJI[choice]} ${RPS_LABEL[choice]} 선택!`, "success");
    renderPvp();
    return;
  }

  // pvp/{matchId} 트랜잭션: 선택 기록 + 양쪽 선택 완료 시 결과 산정까지 원자적으로
  const txResult = await window._runTransaction(
    dbRef("store/pvp/" + matchId),
    (matchData) => {
      if (!matchData || matchData.status !== "active") return;
      if (matchData[choiceField]) return; // 이미 선택 → abort
      matchData[choiceField] = choice;
      if (matchData.choiceA && matchData.choiceB) {
        matchData.result = rpsWinner(matchData.choiceA, matchData.choiceB);
        matchData.status = "done";
      }
      return matchData;
    },
  );

  if (!txResult.committed) { toast("이미 선택했거나 대결이 종료됐어요", "error"); return; }

  toast(`${RPS_EMOJI[choice]} ${RPS_LABEL[choice]} 선택!`, "success");

  // 양쪽 선택 완료 → 코인 분배
  const resolved = txResult.snapshot.val();
  if (resolved.status === "done") {
    await _pvpDistributeCoins(resolved);
  }
}

// 타임아웃 처리 (선택 안 한 쪽 패배)
async function pvpHandleTimeout(m) {
  if (m.status !== "active") return;
  const hasA = !!m.choiceA;
  const hasB = !!m.choiceB;
  if (hasA && hasB) return; // 이미 둘 다 선택됨

  if (window._saveOverride) {
    if (!hasA && !hasB) {
      m.result = "draw"; m.status = "done";
      const uA = store.users[m.challenger], uB = store.users[m.defender];
      if (uA) uA.coins = (uA.coins || 0) + m.amount;
      if (uB) uB.coins = (uB.coins || 0) + m.amount;
    } else if (!hasA) {
      m.choiceA = "timeout"; m.result = "b"; m.status = "done";
      const uB = store.users[m.defender];
      if (uB) uB.coins = (uB.coins || 0) + m.amount * 2;
    } else {
      m.choiceB = "timeout"; m.result = "a"; m.status = "done";
      const uA = store.users[m.challenger];
      if (uA) uA.coins = (uA.coins || 0) + m.amount * 2;
    }
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("⏱️ 시간 초과! 결과가 처리됐습니다", "error");
    renderPvp();
    return;
  }

  // pvp/{matchId} 트랜잭션: active → done 전환이 원자적으로 한 번만 실행되도록
  const txResult = await window._runTransaction(
    dbRef("store/pvp/" + m.id),
    (matchData) => {
      if (!matchData || matchData.status !== "active") return; // 이미 처리됨 → abort
      const a = !!matchData.choiceA, b = !!matchData.choiceB;
      if (a && b) return; // 이미 둘 다 선택됨
      if (!a && !b) { matchData.choiceA = "timeout"; matchData.choiceB = "timeout"; matchData.result = "draw"; }
      else if (!a) { matchData.choiceA = "timeout"; matchData.result = "b"; }
      else { matchData.choiceB = "timeout"; matchData.result = "a"; }
      matchData.status = "done";
      return matchData;
    },
  );

  if (!txResult.committed) return; // 다른 클라이언트가 이미 처리함

  toast("⏱️ 시간 초과! 결과가 처리됐습니다", "error");
  await _pvpDistributeCoins(txResult.snapshot.val());
  renderPvp();
}

// ============================
//  관리자 PvP 승인 렌더
// ============================
function renderAdminPvpSection() {
  const pvpMap = store.pvp || {};
  const pending = Object.values(pvpMap).filter(
    (m) => m.status === "pending_admin",
  );
  const active = Object.values(pvpMap).filter((m) => m.status === "active");
  const done = Object.values(pvpMap)
    .filter((m) => m.status === "done" || m.status === "cancelled")
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 5);

  const el = document.getElementById("admin-pvp-panel");
  if (!el) return;

  const pendingHtml = pending.length
    ? pending
        .map((m) => {
          const nA = store.users[m.challenger]?.nick || m.challenger;
          const nB = store.users[m.defender]?.nick || m.defender;
          return `
      <div class="pvp-admin-row">
        <div>
          <div style="font-weight:800;font-size:0.88rem">⚔️ ${nA} vs ${nB}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">🪙 ${m.amount} × 2 = ${m.amount * 2}</div>
        </div>
        <div style="display:flex;gap:0.4rem">
          <button class="btn btn-primary btn-sm" onclick="adminPvpApprove('${m.id}')">승인</button>
          <button class="btn btn-danger btn-sm" onclick="adminPvpReject('${m.id}')">거절</button>
        </div>
      </div>`;
        })
        .join("")
    : '<div style="color:var(--text-muted);font-size:0.82rem">승인 대기 없음</div>';

  const activeHtml = active.length
    ? active
        .map((m) => {
          const remain = pvpRemainSec(m);
          const nA = store.users[m.challenger]?.nick || m.challenger;
          const nB = store.users[m.defender]?.nick || m.defender;
          return `
        <div class="pvp-admin-row" style="opacity:0.8">
          <div>
            <div style="font-weight:800;font-size:0.85rem">🔴 ${nA} (${m.choiceA ? "✅" : "⏳"}) vs ${nB} (${m.choiceB ? "✅" : "⏳"})</div>
            <div style="font-size:0.72rem;color:var(--text-muted)">🪙${m.amount} | ⏱️ ${remain !== null ? remain + "초" : "-"}</div>
          </div>
          <button class="btn btn-secondary btn-sm" onclick="adminPvpForceCancel('${m.id}')">강제취소</button>
        </div>`;
        })
        .join("")
    : "";

  const doneHtml = done.length
    ? done
        .map((m) => {
          const nA = store.users[m.challenger]?.nick || m.challenger;
          const nB = store.users[m.defender]?.nick || m.defender;
          const resLabel =
            m.status === "cancelled"
              ? "취소"
              : m.result === "draw"
                ? "무승부"
                : m.result === "a"
                  ? `${nA} 승`
                  : `${nB} 승`;
          return `
        <div style="display:flex;justify-content:space-between;padding:0.4rem 0;border-bottom:1px solid var(--border);font-size:0.78rem">
          <span style="color:var(--text-muted)">${nA} vs ${nB}</span>
          <span style="font-weight:800;color:var(--accent2)">${resLabel}</span>
        </div>`;
        })
        .join("")
    : '<div style="color:var(--text-muted);font-size:0.78rem">기록 없음</div>';

  el.innerHTML = `
    <div style="margin-bottom:0.75rem">
      <div style="font-size:0.72rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.5rem">
        ① 승인 대기 (${pending.length}건)
      </div>
      ${pendingHtml}
    </div>
    ${
      active.length
        ? `<div style="margin-bottom:0.75rem">
        <div style="font-size:0.72rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.5rem">
          ② 진행 중 (${active.length}건)
        </div>
        ${activeHtml}
      </div>`
        : ""
    }
    <div>
      <div style="font-size:0.72rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.5rem">
        최근 결과
      </div>
      ${doneHtml}
    </div>`;
}

// 관리자 승인 (코인 변동 없음 — 상태만 변경)
async function adminPvpApprove(matchId) {
  const m = (store.pvp || {})[matchId];
  if (!m || m.status !== "pending_admin") return;

  const nA = store.users[m.challenger]?.nick || m.challenger;
  const nB = store.users[m.defender]?.nick || m.defender;

  if (window._saveOverride) {
    m.status = "active";
    m.activatedAt = Date.now();
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`대결 승인! ⚔️ ${nA} vs ${nB}`, "success");
    renderAdminPvpSection();
    return;
  }

  await window._update(dbRef("store/pvp/" + matchId), { status: "active", activatedAt: Date.now() });
  toast(`대결 승인! ⚔️ ${nA} vs ${nB}`, "success");
}

// 관리자 거절 (코인 전액 반환)
async function adminPvpReject(matchId) {
  const m = (store.pvp || {})[matchId];
  if (!m || m.status !== "pending_admin") return;

  if (window._saveOverride) {
    const uA = store.users[m.challenger], uB = store.users[m.defender];
    if (uA) uA.coins = (uA.coins || 0) + m.amount;
    if (uB) uB.coins = (uB.coins || 0) + m.amount;
    m.status = "cancelled";
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("대결 거절. 양측 코인 반환됨", "success");
    renderAdminPvpSection();
    return;
  }

  await window._update(dbRef("store/pvp/" + matchId), { status: "cancelled" });
  await window._runTransaction(dbRef("store/users/" + m.challenger), (u) => {
    if (!u) return;
    u.coins = (u.coins || 0) + m.amount;
    return u;
  });
  await window._runTransaction(dbRef("store/users/" + m.defender), (u) => {
    if (!u) return;
    u.coins = (u.coins || 0) + m.amount;
    return u;
  });
  toast("대결 거절. 양측 코인 반환됨", "success");
}

// 관리자 강제 취소 (진행 중 — 미선택자 코인 반환)
async function adminPvpForceCancel(matchId) {
  const m = (store.pvp || {})[matchId];
  if (!m || m.status !== "active") return;

  if (window._saveOverride) {
    const uA = store.users[m.challenger], uB = store.users[m.defender];
    if (uA && !m.choiceA) uA.coins = (uA.coins || 0) + m.amount;
    if (uB && !m.choiceB) uB.coins = (uB.coins || 0) + m.amount;
    m.status = "cancelled";
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("강제 취소. 미선택자 코인 반환됨", "success");
    renderAdminPvpSection();
    return;
  }

  await window._update(dbRef("store/pvp/" + matchId), { status: "cancelled" });
  if (!m.choiceA) {
    await window._runTransaction(dbRef("store/users/" + m.challenger), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + m.amount;
      return u;
    });
  }
  if (!m.choiceB) {
    await window._runTransaction(dbRef("store/users/" + m.defender), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + m.amount;
      return u;
    });
  }
  toast("강제 취소. 미선택자 코인 반환됨", "success");
}
