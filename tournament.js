// ============================
//  토너먼트 (싱글 엘리미네이션, 가위바위보)
// ============================
// 1:1 직접 베팅(몰아주기 통로)을 없애고, 참가비를 상금풀로 모아 성적순으로
// 분배하는 구조. 상대는 브래킷으로 무작위 배정되어 특정 계정에 코인을 직접
// 넘길 수 없다.
//
// store.tournament = {
//   status: "idle" | "registering" | "active" | "done",
//   entryCost, prizePool, runnerUpPct,   // 준우승 분배 비율(%)
//   participants: { [uid]: { nick, ts } },
//   matches: { [mid]: {
//     id, round, a, b, choiceA, choiceB, winner,
//     status: "waiting"|"ready"|"done", activatedAt,
//     next, nextSlot, isFinal,
//   } },
//   championUid, runnerUpUid, paid,
//   createdAt, startedAt, finishedAt,
// }

const TOURNEY_CHOICE_TIMEOUT = 60; // 초
let tourneyChoiceTimer = null;

const TRPS_EMOJI = { scissors: "✂️", rock: "✊", paper: "🖐️", timeout: "⌛" };
const TRPS_LABEL = { scissors: "가위", rock: "바위", paper: "보", timeout: "기권" };

function trpsWinner(a, b) {
  if (a === b) return "draw";
  if (
    (a === "rock" && b === "scissors") ||
    (a === "scissors" && b === "paper") ||
    (a === "paper" && b === "rock")
  )
    return "a";
  return "b";
}

function _tnick(uid) {
  if (!uid) return "—";
  return store.users[uid]?.nick || store.tournament?.participants?.[uid]?.nick || uid;
}

function _shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ============================
//  브래킷 생성 (순수 함수 — 테스트 가능)
// ============================
function buildBracket(participantUids, startedAt) {
  const n = participantUids.length;
  if (n < 2) return null;

  let bracketSize = 1;
  while (bracketSize < n) bracketSize *= 2;
  const rounds = Math.round(Math.log2(bracketSize));
  const matches = {};

  // 라운드별 매치 골격 + next 포인터
  const idOf = (r, i) => `m${r}_${i}`;
  for (let r = 1; r <= rounds; r++) {
    const count = bracketSize / Math.pow(2, r);
    for (let i = 0; i < count; i++) {
      const isFinal = r === rounds;
      matches[idOf(r, i)] = {
        id: idOf(r, i),
        round: r,
        a: null,
        b: null,
        choiceA: null,
        choiceB: null,
        winner: null,
        status: "waiting",
        activatedAt: null,
        next: isFinal ? null : idOf(r + 1, Math.floor(i / 2)),
        nextSlot: isFinal ? null : i % 2 === 0 ? "a" : "b",
        isFinal,
      };
    }
  }

  // 1라운드 시드: 셔플된 참가자 + 부전승(bye) 배치
  const players = _shuffle(participantUids);
  const matchesR1 = bracketSize / 2;
  const byes = bracketSize - n; // 부전승 매치 수
  let p = 0;
  for (let i = 0; i < matchesR1; i++) {
    const m = matches[idOf(1, i)];
    m.a = players[p++];
    m.b = i < byes ? null : players[p++]; // 앞쪽 byes개 매치는 부전승
  }

  // 부전승 즉시 처리 + 승자 전파
  for (let i = 0; i < matchesR1; i++) {
    const m = matches[idOf(1, i)];
    if (m.b === null && m.a !== null) {
      m.winner = m.a;
      m.status = "done";
      _propagateWinner(matches, m);
    }
  }

  // ready/waiting 확정
  for (const m of Object.values(matches)) {
    if (m.status === "done") continue;
    if (m.a !== null && m.b !== null) {
      m.status = "ready";
      m.activatedAt = startedAt;
    }
  }

  return matches;
}

// 승자를 다음 매치 슬롯에 기록 (순수 — matches 맵 직접 변경)
function _propagateWinner(matches, m) {
  if (!m.next) return;
  const nm = matches[m.next];
  if (!nm) return;
  nm[m.nextSlot] = m.winner;
  if (nm.a !== null && nm.b !== null && nm.status === "waiting") {
    nm.status = "ready";
    nm.activatedAt = Date.now();
  }
}

// ============================
//  렌더 (플레이어)
// ============================
function renderTournament() {
  const u = store.users[currentUser];
  if (!u) return;
  const t = store.tournament || { status: "idle" };

  const coinEl = document.getElementById("tourney-coin-display");
  if (coinEl) coinEl.textContent = `🪙 ${u.coins || 0}`;
  const nickEl = document.getElementById("tourney-nick-display");
  if (nickEl) nickEl.textContent = currentNick;

  const root = document.getElementById("tourney-content");
  if (!root) return;

  if (t.status === "idle" || !t.status) {
    root.innerHTML = `
      <div class="card" style="text-align:center">
        <div style="font-family:'Jua',sans-serif;font-size:1.3rem;margin-bottom:0.3rem">🏆 토너먼트</div>
        <div style="color:var(--text-muted);font-size:0.88rem">현재 열린 토너먼트가 없어요.<br>관리자가 참가 모집을 시작하면 여기에 표시됩니다.</div>
      </div>`;
    return;
  }

  const partCount = Object.keys(t.participants || {}).length;
  const joined = !!(t.participants || {})[currentUser];
  const headerCard = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem">
        <div style="font-family:'Jua',sans-serif;font-size:1.2rem">🏆 토너먼트</div>
        <span class="tag ${t.status === "active" ? "" : "green"}">${
          { registering: "참가 모집 중", active: "진행 중", done: "종료" }[t.status] || t.status
        }</span>
      </div>
      <div style="display:flex;gap:0.5rem">
        <div class="stat-box" style="flex:1"><div class="stat-val" style="color:var(--coin);font-size:1.3rem">${t.prizePool || 0}🪙</div><div class="stat-label">상금풀</div></div>
        <div class="stat-box" style="flex:1"><div class="stat-val" style="font-size:1.3rem">${partCount}명</div><div class="stat-label">참가자</div></div>
        <div class="stat-box" style="flex:1"><div class="stat-val" style="font-size:1.3rem">${t.entryCost || 0}🪙</div><div class="stat-label">참가비</div></div>
      </div>
    </div>`;

  let body = "";
  if (t.status === "registering") {
    body = `
      <div class="card">
        ${
          joined
            ? `<div style="text-align:center;color:var(--accent3);font-weight:800;margin-bottom:0.6rem">✅ 참가 완료! 시작을 기다리는 중…</div>
               <button class="btn btn-secondary" onclick="tourneyLeave()">참가 취소 (환불)</button>`
            : `<button class="btn btn-primary" onclick="tourneyJoin()">⚔️ 참가하기 (${t.entryCost || 0}🪙)</button>
               <div style="font-size:0.75rem;color:var(--text-muted);margin-top:0.5rem;line-height:1.6">참가비는 상금풀에 적립되고, 우승자(또는 상위권)가 가져갑니다.</div>`
        }
      </div>
      ${_renderParticipantList(t)}`;
  } else if (t.status === "active") {
    body = _renderMyMatch(t) + _renderBracket(t);
  } else if (t.status === "done") {
    body = _renderDoneSummary(t) + _renderBracket(t);
  }

  root.innerHTML = headerCard + body;
}

function _renderParticipantList(t) {
  const ps = Object.entries(t.participants || {}).sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));
  if (!ps.length) return `<div class="card"><div style="color:var(--text-muted);font-size:0.85rem;text-align:center">아직 참가자가 없어요</div></div>`;
  return `<div class="card"><div class="card-title">참가자 (${ps.length})</div>${ps
    .map(([uid, p]) => `<div class="user-row"><div class="user-nick">${escHtml(p.nick || uid)}</div>${uid === currentUser ? '<span class="tag green">나</span>' : ""}</div>`)
    .join("")}</div>`;
}

function _myActiveMatch(t) {
  const ms = Object.values(t.matches || {});
  return ms.find(
    (m) => m.status === "ready" && (m.a === currentUser || m.b === currentUser),
  );
}

function _renderMyMatch(t) {
  // 내가 아직 살아있는지 / 현재 매치
  const matches = Object.values(t.matches || {});
  const mine = _myActiveMatch(t);
  if (mine) {
    const iAmA = mine.a === currentUser;
    const myChoice = iAmA ? mine.choiceA : mine.choiceB;
    const oppUid = iAmA ? mine.b : mine.a;
    const remain = tourneyRemainSec(mine);
    if (!myChoice) {
      const timer = remain !== null
        ? `<div style="font-size:0.8rem;color:${remain <= 10 ? "#e63946" : "var(--text-muted)"};margin-bottom:0.5rem">⏱️ 남은 시간: ${remain}초 (미선택 시 기권 패)</div>`
        : "";
      return `
        <div class="card" style="border-color:rgba(255,107,53,0.4)">
          <div class="card-title">🥊 ${mine.round}라운드 — vs ${escHtml(_tnick(oppUid))}</div>
          ${timer}
          <div style="display:flex;gap:0.4rem">
            <button class="btn pvp-rps-btn" onclick="tourneyChoose('${mine.id}','scissors')">✂️ 가위</button>
            <button class="btn pvp-rps-btn" onclick="tourneyChoose('${mine.id}','rock')">✊ 바위</button>
            <button class="btn pvp-rps-btn" onclick="tourneyChoose('${mine.id}','paper')">🖐️ 보</button>
          </div>
        </div>`;
    }
    return `
      <div class="card">
        <div class="card-title">🥊 ${mine.round}라운드 — vs ${escHtml(_tnick(oppUid))}</div>
        <div style="color:var(--accent3);font-weight:800">✅ ${TRPS_EMOJI[myChoice]} ${TRPS_LABEL[myChoice]} 선택 완료</div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.3rem">상대 선택 대기 중… (비기면 자동 재대결)</div>
      </div>`;
  }

  // 내 상태: 탈락 / 다음 상대 대기 / 우승
  const involved = matches.filter((m) => m.a === currentUser || m.b === currentUser);
  const lost = involved.find((m) => m.status === "done" && m.winner && m.winner !== currentUser);
  const stillIn = !lost && involved.some((m) => m.winner === currentUser);
  if (lost) {
    return `<div class="card" style="text-align:center"><div style="font-size:1.1rem;font-weight:800;color:#e63946">탈락 — ${lost.round}라운드</div><div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.3rem">다음 기회에! 브래킷은 아래에서 계속 볼 수 있어요.</div></div>`;
  }
  if (stillIn) {
    return `<div class="card" style="text-align:center"><div style="font-size:1rem;font-weight:800;color:var(--accent3)">✅ 다음 라운드 진출! 다음 상대를 기다리는 중…</div></div>`;
  }
  // 참가 안 했거나 시작 전 진입
  if (!(t.participants || {})[currentUser]) {
    return `<div class="card" style="text-align:center;color:var(--text-muted);font-size:0.88rem">이번 토너먼트에는 참가하지 않았어요. 관람만 가능합니다.</div>`;
  }
  return "";
}

function _renderDoneSummary(t) {
  const champ = t.championUid;
  const runner = t.runnerUpUid;
  const pool = t.prizePool || 0;
  const runnerAmt = Math.floor((pool * (t.runnerUpPct || 0)) / 100);
  const champAmt = pool - runnerAmt;
  const mine =
    champ === currentUser
      ? `<div style="color:var(--coin);font-weight:800;font-size:1rem;margin-top:0.4rem">🎉 우승! +${champAmt}🪙</div>`
      : runner === currentUser
        ? `<div style="color:var(--accent3);font-weight:800;margin-top:0.4rem">🥈 준우승! +${runnerAmt}🪙</div>`
        : "";
  return `
    <div class="card" style="text-align:center;border-color:rgba(255,209,102,0.5)">
      <div style="font-family:'Jua',sans-serif;font-size:1.4rem">🏆 우승: ${escHtml(_tnick(champ))}</div>
      ${runner ? `<div style="font-size:0.9rem;color:var(--text-muted);margin-top:0.2rem">🥈 준우승: ${escHtml(_tnick(runner))}</div>` : ""}
      <div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.3rem">상금풀 ${pool}🪙 (우승 ${champAmt} / 준우승 ${runnerAmt})</div>
      ${mine}
    </div>`;
}

function _renderBracket(t) {
  const matches = Object.values(t.matches || {});
  if (!matches.length) return "";
  const byRound = {};
  matches.forEach((m) => {
    (byRound[m.round] = byRound[m.round] || []).push(m);
  });
  const rounds = Object.keys(byRound).map(Number).sort((a, b) => a - b);
  const maxR = Math.max(...rounds);
  const roundName = (r) =>
    r === maxR ? "결승" : r === maxR - 1 ? "준결승" : `${r}라운드`;

  const rowsHtml = rounds
    .map((r) => {
      const ms = byRound[r]
        .filter((m) => !(m.b === null && m.status === "done")) // 부전승 매치는 숨김
        .sort((a, b) => a.id.localeCompare(b.id));
      if (!ms.length) return "";
      const cards = ms
        .map((m) => {
          const aw = m.status === "done" && m.winner === m.a;
          const bw = m.status === "done" && m.winner === m.b;
          const side = (uid, isWin, choice) =>
            `<div style="display:flex;justify-content:space-between;font-weight:${isWin ? 800 : 500};color:${isWin ? "var(--accent3)" : m.status === "done" ? "var(--text-muted)" : "var(--text)"}">
               <span>${escHtml(_tnick(uid))}${uid === currentUser ? " (나)" : ""}</span>
               <span>${choice ? TRPS_EMOJI[choice] || "" : ""}${isWin ? " ✓" : ""}</span>
             </div>`;
          return `<div style="background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:0.4rem 0.6rem;margin-bottom:0.4rem;font-size:0.8rem">
            ${side(m.a, aw, m.choiceA)}
            <div style="border-top:1px dashed var(--border);margin:0.25rem 0"></div>
            ${side(m.b, bw, m.choiceB)}
          </div>`;
        })
        .join("");
      return `<div style="margin-bottom:0.6rem"><div style="font-size:0.72rem;font-weight:800;color:var(--accent2);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.4rem">${roundName(r)}</div>${cards}</div>`;
    })
    .join("");

  return `<div class="card"><div class="card-title">📊 대진표</div>${rowsHtml}</div>`;
}

function tourneyRemainSec(m) {
  if (!m.activatedAt) return null;
  const elapsed = Math.floor((Date.now() - m.activatedAt) / 1000);
  return Math.max(0, TOURNEY_CHOICE_TIMEOUT - elapsed);
}

// ============================
//  선택 타이머
// ============================
function checkTournamentTurn() {
  if (tourneyChoiceTimer) {
    clearInterval(tourneyChoiceTimer);
    tourneyChoiceTimer = null;
  }
  const t = store.tournament || {};
  if (t.status !== "active") return;
  const hasReady = Object.values(t.matches || {}).some(
    (m) => m.status === "ready" && (m.a === currentUser || m.b === currentUser),
  );
  if (!hasReady) return;

  tourneyChoiceTimer = setInterval(() => {
    const page = document.getElementById("page-tournament");
    if (!page || !page.classList.contains("active")) {
      clearInterval(tourneyChoiceTimer);
      tourneyChoiceTimer = null;
      return;
    }
    const t2 = store.tournament || {};
    Object.values(t2.matches || {}).forEach((m) => {
      if (m.status !== "ready") return;
      if (m.a !== currentUser && m.b !== currentUser) return;
      const remain = tourneyRemainSec(m);
      if (remain !== null && remain <= 0) tourneyHandleTimeout(m);
    });
    renderTournament();
  }, 1000);
}

// ============================
//  플레이어 액션
// ============================
async function tourneyJoin() {
  const t = store.tournament || {};
  if (t.status !== "registering") { toast("지금은 참가할 수 없어요", "error"); return; }
  if ((t.participants || {})[currentUser]) { toast("이미 참가했어요", "error"); return; }
  const cost = t.entryCost || 0;

  if (window._saveOverride) {
    const u = store.users[currentUser];
    if ((u.coins || 0) < cost) { toast("코인이 부족해요!", "error"); return; }
    u.coins -= cost;
    if (!t.participants) t.participants = {};
    t.participants[currentUser] = { nick: currentNick, ts: Date.now() };
    t.prizePool = (t.prizePool || 0) + cost;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("참가 완료!", "success");
    renderTournament();
    return;
  }

  const tx = await window._runTransaction(dbRef("store/users/" + currentUser), (u) => {
    if (!u || (u.coins || 0) < cost) return;
    u.coins = (u.coins || 0) - cost;
    return u;
  });
  if (!tx.committed) { toast("코인이 부족해요!", "error"); return; }

  const tx2 = await window._runTransaction(dbRef("store/tournament"), (data) => {
    if (!data || data.status !== "registering") return;
    if (!data.participants) data.participants = {};
    if (data.participants[currentUser]) return; // 이미 참가 (중복 방지)
    data.participants[currentUser] = { nick: currentNick, ts: Date.now() };
    data.prizePool = (data.prizePool || 0) + cost;
    return data;
  });
  if (!tx2.committed) {
    // 참가 등록 실패 → 코인 환불
    await window._runTransaction(dbRef("store/users/" + currentUser), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + cost;
      return u;
    });
    toast("참가 처리에 실패했어요. 코인은 환불됩니다.", "error");
    return;
  }
  if (typeof markGamePlayed === 'function') markGamePlayed('tournament');
  toast("참가 완료!", "success");
}

async function tourneyLeave() {
  const t = store.tournament || {};
  if (t.status !== "registering") { toast("지금은 취소할 수 없어요", "error"); return; }
  if (!(t.participants || {})[currentUser]) return;
  const cost = t.entryCost || 0;

  if (window._saveOverride) {
    delete t.participants[currentUser];
    t.prizePool = Math.max(0, (t.prizePool || 0) - cost);
    const u = store.users[currentUser];
    if (u) u.coins = (u.coins || 0) + cost;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("참가 취소. 환불됨", "success");
    renderTournament();
    return;
  }

  const tx = await window._runTransaction(dbRef("store/tournament"), (data) => {
    if (!data || data.status !== "registering") return;
    if (!data.participants || !data.participants[currentUser]) return;
    delete data.participants[currentUser];
    data.prizePool = Math.max(0, (data.prizePool || 0) - cost);
    return data;
  });
  if (!tx.committed) { toast("취소 실패", "error"); return; }
  await window._runTransaction(dbRef("store/users/" + currentUser), (u) => {
    if (!u) return;
    u.coins = (u.coins || 0) + cost;
    return u;
  });
  toast("참가 취소. 환불됨", "success");
}

async function tourneyChoose(matchId, choice) {
  const t = store.tournament || {};
  const m = (t.matches || {})[matchId];
  if (!m || m.status !== "ready") { toast("지금 선택할 수 없어요", "error"); return; }
  const remain = tourneyRemainSec(m);
  if (remain !== null && remain <= 0) { toast("시간이 초과됐어요!", "error"); return; }
  const iAmA = m.a === currentUser;
  if (!iAmA && m.b !== currentUser) return;
  const field = iAmA ? "choiceA" : "choiceB";

  if (window._saveOverride) {
    if (m[field]) { toast("이미 선택했어요!", "error"); return; }
    m[field] = choice;
    if (m.choiceA && m.choiceB) _tourneyResolveLocal(t, m);
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(`${TRPS_EMOJI[choice]} ${TRPS_LABEL[choice]} 선택!`, "success");
    renderTournament();
    return;
  }

  const tx = await window._runTransaction(dbRef("store/tournament/matches/" + matchId), (md) => {
    if (!md || md.status !== "ready") return;
    if (md[field]) return; // 이미 선택
    md[field] = choice;
    if (md.choiceA && md.choiceB) {
      const w = trpsWinner(md.choiceA, md.choiceB);
      if (w === "draw") {
        md.choiceA = null;
        md.choiceB = null; // 무승부 → 재대결
        md.activatedAt = Date.now();
      } else {
        md.winner = w === "a" ? md.a : md.b;
        md.status = "done";
      }
    }
    return md;
  });
  if (!tx.committed) { toast("이미 선택했거나 종료됐어요", "error"); return; }
  toast(`${TRPS_EMOJI[choice]} ${TRPS_LABEL[choice]} 선택!`, "success");

  const resolved = tx.snapshot.val();
  if (resolved.status === "done") await _tourneyAdvance(resolved);
}

async function tourneyHandleTimeout(m) {
  if (m.status !== "ready") return;
  const hasA = !!m.choiceA, hasB = !!m.choiceB;
  if (hasA && hasB) return;

  if (window._saveOverride) {
    if (!hasA && !hasB) {
      m.choiceA = "timeout"; m.choiceB = "timeout";
      m.winner = Math.random() < 0.5 ? m.a : m.b;
    } else if (!hasA) { m.choiceA = "timeout"; m.winner = m.b; }
    else { m.choiceB = "timeout"; m.winner = m.a; }
    m.status = "done";
    _tourneyAdvanceLocal(store.tournament, m);
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderTournament();
    return;
  }

  const tx = await window._runTransaction(dbRef("store/tournament/matches/" + m.id), (md) => {
    if (!md || md.status !== "ready") return;
    const a = !!md.choiceA, b = !!md.choiceB;
    if (a && b) return;
    if (!a && !b) {
      md.choiceA = "timeout"; md.choiceB = "timeout";
      md.winner = Math.random() < 0.5 ? md.a : md.b;
    } else if (!a) { md.choiceA = "timeout"; md.winner = md.b; }
    else { md.choiceB = "timeout"; md.winner = md.a; }
    md.status = "done";
    return md;
  });
  if (!tx.committed) return;
  await _tourneyAdvance(tx.snapshot.val());
}

// 승자 전파 (Firebase) — done 매치 하나를 받아 다음 매치에 기록하거나 우승 확정
async function _tourneyAdvance(m) {
  if (m.isFinal || !m.next) {
    await _tourneyFinish(m);
    return;
  }
  await window._runTransaction(dbRef("store/tournament/matches/" + m.next), (nm) => {
    if (!nm) return;
    if (nm[m.nextSlot] === m.winner) return; // 이미 기록됨 (멱등)
    nm[m.nextSlot] = m.winner;
    if (nm.a !== null && nm.b !== null && nm.status === "waiting") {
      nm.status = "ready";
      nm.activatedAt = Date.now();
    }
    return nm;
  });
}

// 우승 확정 + 상금 분배 (멱등: paid 플래그)
async function _tourneyFinish(finalMatch) {
  const tx = await window._runTransaction(dbRef("store/tournament"), (data) => {
    if (!data || data.paid) return; // 이미 정산
    data.status = "done";
    data.championUid = finalMatch.winner;
    data.runnerUpUid = finalMatch.winner === finalMatch.a ? finalMatch.b : finalMatch.a;
    data.paid = true;
    data.finishedAt = Date.now();
    return data;
  });
  if (!tx.committed) return; // 다른 클라가 정산함

  const t = tx.snapshot.val();
  const pool = t.prizePool || 0;
  const runnerAmt = Math.floor((pool * (t.runnerUpPct || 0)) / 100);
  const champAmt = pool - runnerAmt;
  if (t.championUid && champAmt > 0) {
    await window._runTransaction(dbRef("store/users/" + t.championUid), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + champAmt;
      return u;
    });
  }
  if (t.runnerUpUid && runnerAmt > 0) {
    await window._runTransaction(dbRef("store/users/" + t.runnerUpUid), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + runnerAmt;
      return u;
    });
  }
  toast(`🏆 ${_tnick(t.championUid)} 우승! 상금 정산 완료`, "success");
}

// ── localStorage 폴백 전용 ──
function _tourneyResolveLocal(t, m) {
  const w = trpsWinner(m.choiceA, m.choiceB);
  if (w === "draw") { m.choiceA = null; m.choiceB = null; m.activatedAt = Date.now(); return; }
  m.winner = w === "a" ? m.a : m.b;
  m.status = "done";
  _tourneyAdvanceLocal(t, m);
}
function _tourneyAdvanceLocal(t, m) {
  if (m.isFinal || !m.next) { _tourneyFinishLocal(t, m); return; }
  const nm = t.matches[m.next];
  nm[m.nextSlot] = m.winner;
  if (nm.a !== null && nm.b !== null && nm.status === "waiting") {
    nm.status = "ready"; nm.activatedAt = Date.now();
  }
}
function _tourneyFinishLocal(t, finalMatch) {
  if (t.paid) return;
  t.status = "done";
  t.championUid = finalMatch.winner;
  t.runnerUpUid = finalMatch.winner === finalMatch.a ? finalMatch.b : finalMatch.a;
  t.paid = true;
  t.finishedAt = Date.now();
  const pool = t.prizePool || 0;
  const runnerAmt = Math.floor((pool * (t.runnerUpPct || 0)) / 100);
  const champAmt = pool - runnerAmt;
  const c = store.users[t.championUid];
  if (c && champAmt > 0) c.coins = (c.coins || 0) + champAmt;
  const r = store.users[t.runnerUpUid];
  if (r && runnerAmt > 0) r.coins = (r.coins || 0) + runnerAmt;
}

// ============================
//  관리자
// ============================
function renderAdminTournamentSection() {
  const el = document.getElementById("admin-tournament-panel");
  if (!el) return;
  const t = store.tournament || { status: "idle" };
  const partCount = Object.keys(t.participants || {}).length;

  if (t.status === "idle" || !t.status) {
    el.innerHTML = `
      <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.6rem">참가비를 모아 상금풀로 만들고, 우승자에게 분배합니다. 상대는 무작위 배정됩니다.</div>
      <div class="input-group"><label>참가비 (🪙)</label><input type="number" id="tourney-entry" min="0" value="${t.entryCost || 50}"></div>
      <div class="input-group"><label>준우승 분배 (%)</label><input type="number" id="tourney-runnerpct" min="0" max="50" value="${t.runnerUpPct || 0}"></div>
      <button class="btn btn-primary" onclick="adminTourneyOpen()">📣 참가 모집 시작</button>`;
    return;
  }

  const partList = Object.entries(t.participants || {})
    .map(([uid, p]) => `<span class="tag" style="margin:0.15rem">${escHtml(p.nick || uid)}</span>`)
    .join("") || '<span style="color:var(--text-muted);font-size:0.8rem">없음</span>';

  if (t.status === "registering") {
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;margin-bottom:0.5rem">
        <span style="font-weight:800">📣 참가 모집 중</span>
        <span style="color:var(--text-muted);font-size:0.85rem">상금풀 ${t.prizePool || 0}🪙 · ${partCount}명</span>
      </div>
      <div style="margin-bottom:0.75rem">${partList}</div>
      <button class="btn btn-primary" onclick="adminTourneyStart()" ${partCount < 2 ? "disabled style=opacity:0.5" : ""}>🚀 토너먼트 시작 (${partCount}명)</button>
      <button class="btn btn-secondary btn-sm" style="margin-top:0.4rem" onclick="adminTourneyCancel()">모집 취소 (전원 환불)</button>`;
    return;
  }

  if (t.status === "active") {
    const ready = Object.values(t.matches || {}).filter((m) => m.status === "ready");
    const readyHtml = ready.length
      ? ready
          .map((m) => {
            const remain = tourneyRemainSec(m);
            return `<div class="pvp-admin-row" style="opacity:0.85">
              <div><div style="font-weight:800;font-size:0.84rem">${m.round}R: ${escHtml(_tnick(m.a))} (${m.choiceA ? "✅" : "⏳"}) vs ${escHtml(_tnick(m.b))} (${m.choiceB ? "✅" : "⏳"})</div>
              <div style="font-size:0.72rem;color:var(--text-muted)">⏱️ ${remain !== null ? remain + "초" : "-"}</div></div>
              <button class="btn btn-secondary btn-sm" onclick="adminTourneyForce('${m.id}')">강제 판정</button>
            </div>`;
          })
          .join("")
      : '<div style="color:var(--text-muted);font-size:0.8rem">진행 가능한 매치 없음 (대기 중)</div>';
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;margin-bottom:0.5rem">
        <span style="font-weight:800">🔴 진행 중</span>
        <span style="color:var(--text-muted);font-size:0.85rem">상금풀 ${t.prizePool || 0}🪙</span>
      </div>
      ${readyHtml}
      <button class="btn btn-secondary btn-sm" style="margin-top:0.6rem" onclick="adminTourneyVoid()">⚠️ 무효화 (전원 참가비 환불)</button>`;
    return;
  }

  // done
  el.innerHTML = `
    <div style="text-align:center;margin-bottom:0.6rem">
      <div style="font-weight:800">🏆 우승: ${escHtml(_tnick(t.championUid))}</div>
      ${t.runnerUpUid ? `<div style="font-size:0.82rem;color:var(--text-muted)">🥈 ${escHtml(_tnick(t.runnerUpUid))}</div>` : ""}
    </div>
    <button class="btn btn-primary btn-sm" onclick="adminTourneyReset()">새 토너먼트 준비</button>`;
}

async function _tourneyWrite(data, okMsg) {
  if (window._saveOverride) {
    store.tournament = data;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    if (okMsg) toast(okMsg, "success");
    renderAdminTournamentSection();
    return;
  }
  await window._set(dbRef("store/tournament"), data);
  if (okMsg) toast(okMsg, "success");
}

async function adminTourneyOpen() {
  const entryCost = Math.max(0, parseInt(document.getElementById("tourney-entry").value) || 0);
  const runnerUpPct = Math.max(0, Math.min(50, parseInt(document.getElementById("tourney-runnerpct").value) || 0));
  await _tourneyWrite(
    { status: "registering", entryCost, runnerUpPct, prizePool: 0, participants: {}, matches: {}, paid: false, createdAt: Date.now() },
    "참가 모집을 시작했어요",
  );
}

async function adminTourneyStart() {
  const t = store.tournament || {};
  if (t.status !== "registering") return;
  const uids = Object.keys(t.participants || {});
  if (uids.length < 2) { toast("참가자가 2명 이상이어야 해요", "error"); return; }
  const startedAt = Date.now();
  const matches = buildBracket(uids, startedAt);
  if (!matches) { toast("브래킷 생성 실패", "error"); return; }
  const data = { ...t, status: "active", matches, startedAt };
  await _tourneyWrite(data, `토너먼트 시작! (${uids.length}명)`);
}

async function adminTourneyCancel() {
  const t = store.tournament || {};
  if (t.status !== "registering") return;
  await _tourneyRefundAll(t);
  await _tourneyWrite({ status: "idle" }, "모집 취소. 참가비 전원 환불됨");
}

async function adminTourneyVoid() {
  const t = store.tournament || {};
  if (t.status !== "active") return;
  if (!confirm("진행 중인 토너먼트를 무효화하고 전원에게 참가비를 환불할까요?")) return;
  await _tourneyRefundAll(t);
  await _tourneyWrite({ status: "idle" }, "토너먼트 무효화. 전원 환불됨");
}

// 참가자 전원에게 참가비 환불
async function _tourneyRefundAll(t) {
  const cost = t.entryCost || 0;
  if (cost <= 0) return;
  const uids = Object.keys(t.participants || {});
  if (window._saveOverride) {
    uids.forEach((uid) => {
      const u = store.users[uid];
      if (u) u.coins = (u.coins || 0) + cost;
    });
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    return;
  }
  for (const uid of uids) {
    await window._runTransaction(dbRef("store/users/" + uid), (u) => {
      if (!u) return;
      u.coins = (u.coins || 0) + cost;
      return u;
    });
  }
}

async function adminTourneyForce(matchId) {
  const t = store.tournament || {};
  const m = (t.matches || {})[matchId];
  if (!m || m.status !== "ready") return;
  await tourneyHandleTimeout(m); // 미선택자 기권 처리, 둘 다 미선택이면 랜덤
  toast("강제 판정 완료", "success");
  renderAdminTournamentSection();
}

async function adminTourneyReset() {
  await _tourneyWrite({ status: "idle" }, "초기화 완료");
}
