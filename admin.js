// ============================
//  ADMIN
// ============================
function renderAdmin() {
  const betChk = document.getElementById("admin-betting-open");
  if (betChk) {
    betChk.checked = !!store.bettingOpen;
    const autoOn =
      !!store.settings?.bettingSchedule?.enabled &&
      !!store.settings?.operatingHours?.enabled;
    betChk.disabled = autoOn;
    const noteEl = document.getElementById("admin-betting-auto-note");
    if (noteEl) {
      noteEl.textContent = autoOn
        ? "🔒 전역 운영 시간으로 자동 운영 중 — 수동 토글 비활성"
        : "OFF 시 베팅 마감";
    }
  }

  const opHoursEl = document.getElementById("admin-operating-hours");
  if (opHoursEl && typeof renderOperatingHoursEditor === "function") {
    opHoursEl.innerHTML = renderOperatingHoursEditor();
  }

  const betSchedEl = document.getElementById("admin-betting-schedule");
  if (betSchedEl && typeof renderScheduleEditor === "function") {
    betSchedEl.innerHTML = renderScheduleEditor(
      "betting",
      store.settings?.bettingSchedule,
      "window",
    );
  }

  const snEl = document.getElementById("admin-snack-list");
  snEl.innerHTML =
    store.snacks
      .map(
        (s, i) => `
    <div class="user-row">
      <div style="font-size:1.2rem">${s.emoji}</div>
      <div style="flex:1;font-size:0.85rem">${s.name} (${s.count}개)</div>
      <button class="btn btn-danger btn-sm" onclick="removeSnack(${i})">삭제</button>
    </div>`,
      )
      .join("") ||
    '<div style="color:var(--text-muted);font-size:0.82rem">간식 없음</div>';

  // 참가자 요약 + 온라인 현황
  const userCount = Object.keys(store.users).length;
  const totalBalls = Object.values(store.users).reduce(
    (s, u) => s + (u.balls || 0),
    0,
  );

  const online = window._onlinePresence || {};
  const onlineEntries = Object.entries(online)
    .sort((a, b) => (b[1].lastActive || 0) - (a[1].lastActive || 0));
  const onlineCount = onlineEntries.length;

  const onlineChips = onlineEntries
    .map(([, p]) => `
      <span style="display:inline-flex;align-items:center;gap:0.3rem;
        padding:0.2rem 0.5rem;border-radius:20px;font-size:0.72rem;font-weight:700;
        background:rgba(6,214,160,0.12);border:1px solid rgba(6,214,160,0.3);
        color:var(--accent3)">
        <span style="width:6px;height:6px;border-radius:50%;background:#06d6a0;display:inline-block"></span>
        ${p.nick || "?"}
      </span>`)
    .join("");

  document.getElementById("admin-users-summary").innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:${onlineCount ? "0.6rem" : "0"}">
      <div style="font-size:0.85rem">
        참가자 <b style="color:var(--accent2)">${userCount}명</b>
        &nbsp;·&nbsp; 총 볼 <b style="color:var(--accent3)">🎳 ${totalBalls}</b>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="showPage('admin-users');renderAdminUsers()">관리 →</button>
    </div>
    ${onlineCount ? `
    <div style="padding:0.5rem 0.6rem;background:rgba(6,214,160,0.06);
      border:1px solid rgba(6,214,160,0.2);border-radius:10px">
      <div style="font-size:0.72rem;font-weight:800;color:var(--accent3);margin-bottom:0.35rem">
        🟢 온라인 ${onlineCount}명
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.3rem">${onlineChips}</div>
    </div>` : `
    <div style="font-size:0.72rem;color:var(--text-muted)">🔴 온라인 0명</div>`}
    ${renderBetsBreakdown()}`;

  renderGameToggles();
  renderInviteCodeSection();
  renderAdminHJSection();
  renderAdminExchange();
  renderAdminSlotPanel();
  if (typeof renderAdminPlinkoPanel === "function") renderAdminPlinkoPanel();
  if (typeof renderAdminTournamentSection === "function")
    renderAdminTournamentSection();
  if (typeof renderAdminRoulettePanel === "function")
    renderAdminRoulettePanel();
  if (typeof renderAdminHorseracePanel === "function")
    renderAdminHorseracePanel();
  if (typeof renderAdminLotteryPanel === "function")
    renderAdminLotteryPanel();
  if (typeof renderAdminStockPanel === "function")
    renderAdminStockPanel();
  if (typeof renderAdminRafflePanel === "function")
    renderAdminRafflePanel();
  renderNoticeSection();
  if (typeof renderAdminAchievementsPanel === "function") renderAdminAchievementsPanel();
  renderAdminLogs();

  const qTypeEl = document.getElementById("new-q-type");
  if (qTypeEl)
    qTypeEl.onchange = function () {
      document.getElementById("new-q-choices-wrap").style.display =
        this.value === "choice" ? "block" : "none";
    };
}

// 간식별 누가 얼마나 베팅했는지 빠른 요약
function renderBetsBreakdown() {
  const snacks = store.snacks || [];
  if (!snacks.length) return "";

  // 간식별 베팅자 모으기
  const perSnack = {};
  let anyBet = false;
  for (const [uid, u] of Object.entries(store.users || {})) {
    const bets = u.bets || {};
    for (const [sid, amt] of Object.entries(bets)) {
      const n = amt | 0;
      if (n <= 0) continue;
      anyBet = true;
      if (!perSnack[sid]) perSnack[sid] = [];
      perSnack[sid].push({ nick: u.nick || uid, amt: n });
    }
  }
  if (!anyBet) {
    return `
      <div style="margin-top:0.6rem;padding:0.5rem 0.6rem;background:var(--surface2);
        border-radius:10px;font-size:0.74rem;color:var(--text-muted);text-align:center">
        아직 베팅한 사람이 없어요
      </div>`;
  }

  const rows = snacks
    .map((s) => {
      const list = (perSnack[s.id] || []).sort((a, b) => b.amt - a.amt);
      if (!list.length) return "";
      const total = list.reduce((acc, b) => acc + b.amt, 0);
      const chips = list
        .map(
          (b) => `
        <span style="display:inline-flex;align-items:center;gap:0.3rem;
          padding:0.15rem 0.45rem;border-radius:14px;
          background:rgba(255,209,102,0.1);border:1px solid rgba(255,209,102,0.3);
          font-size:0.72rem">
          <b>${escHtml(b.nick)}</b>
          <span style="color:var(--accent3);font-weight:800">🎳${b.amt}</span>
        </span>`,
        )
        .join("");
      return `
        <div style="padding:0.5rem 0;border-top:1px solid var(--border)">
          <div style="display:flex;align-items:center;gap:0.4rem;margin-bottom:0.35rem">
            <span style="font-size:1.1rem">${s.emoji}</span>
            <span style="font-weight:800;font-size:0.86rem">${escHtml(s.name)}</span>
            <span style="margin-left:auto;font-size:0.78rem;color:var(--accent3);font-weight:800">
              🎳 ${total} · ${list.length}명
            </span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.3rem">${chips}</div>
        </div>`;
    })
    .filter(Boolean)
    .join("");

  return `
    <div style="margin-top:0.6rem;padding:0.5rem 0.6rem;background:var(--surface2);border-radius:10px">
      <div style="font-size:0.7rem;font-weight:800;color:var(--text-muted);
        text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.2rem">
        🎯 베팅 현황 (간식별)
      </div>
      ${rows}
    </div>`;
}

async function toggleBetting() {
  const val = document.getElementById("admin-betting-open").checked;
  if (window._saveOverride) {
    store.bettingOpen = val;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast(val ? "베팅 오픈!" : "베팅 마감!", "success");
    return;
  }
  await window._update(dbRef("store"), { bettingOpen: val });
  toast(val ? "베팅 오픈!" : "베팅 마감!", "success");
}

async function addSurveyQ() {
  const text = document.getElementById("new-q-text").value.trim();
  const type = document.getElementById("new-q-type").value;
  const answer = document.getElementById("new-q-answer").value.trim();
  if (!text || !answer) { toast("질문과 정답을 입력해주세요", "error"); return; }
  const q = { id: Date.now(), text, type, answer };
  if (type === "choice") {
    q.choices = document.getElementById("new-q-choices").value
      .split(",").map((s) => s.trim()).filter(Boolean);
    if (!q.choices.length) { toast("선택지를 입력해주세요", "error"); return; }
  }
  const newQuestions = [...(store.surveyQuestions || []), q];
  document.getElementById("new-q-text").value = "";
  document.getElementById("new-q-answer").value = "";
  document.getElementById("new-q-choices").value = "";
  if (window._saveOverride) {
    store.surveyQuestions = newQuestions;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("문항 추가됨", "success");
    renderAdmin();
    return;
  }
  await window._set(dbRef("store/surveyQuestions"), newQuestions);
  toast("문항 추가됨", "success");
}

async function removeSurveyQ(i) {
  const newQuestions = (store.surveyQuestions || []).filter((_, idx) => idx !== i);
  if (window._saveOverride) {
    store.surveyQuestions = newQuestions;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderAdmin();
    return;
  }
  await window._set(dbRef("store/surveyQuestions"), newQuestions);
}

async function addSnack() {
  const name = document.getElementById("new-snack-name").value.trim();
  const emoji = document.getElementById("new-snack-emoji").value.trim() || "🍬";
  const count = parseInt(document.getElementById("new-snack-count").value);
  if (!name || isNaN(count) || count < 1) { toast("간식 정보를 올바르게 입력해주세요", "error"); return; }
  const newSnacks = [...store.snacks, { id: Date.now(), name, emoji, count }];
  document.getElementById("new-snack-name").value = "";
  document.getElementById("new-snack-emoji").value = "";
  document.getElementById("new-snack-count").value = "";
  if (window._saveOverride) {
    store.snacks = newSnacks;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    toast("간식 추가됨", "success");
    renderAdmin();
    return;
  }
  await window._set(dbRef("store/snacks"), newSnacks);
  toast("간식 추가됨", "success");
}

async function removeSnack(i) {
  const newSnacks = store.snacks.filter((_, idx) => idx !== i);
  if (window._saveOverride) {
    store.snacks = newSnacks;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    renderAdmin();
    return;
  }
  await window._set(dbRef("store/snacks"), newSnacks);
}
async function removeUser(uid) {
  const displayNick = store.users[uid]?.nick || uid;
  if (window._saveOverride) {
    delete store.users[uid];
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    if (typeof logAdminAction === "function")
      await logAdminAction("user_remove", `유저 삭제: ${displayNick}`);
    renderAdminUsers();
    return;
  }
  await window._remove(dbRef("store/users/" + uid));
  if (typeof logAdminAction === "function")
    await logAdminAction("user_remove", `유저 삭제: ${displayNick}`);
}

// ============================
//  ADMIN USERS PAGE
// ============================
function renderAdminUsers() {
  const entries = Object.entries(store.users);
  const totalBallsPerSnack = {};
  Object.values(store.users).forEach((u) => {
    Object.entries(u.bets || {}).forEach(([sid, amt]) => {
      totalBallsPerSnack[sid] = (totalBallsPerSnack[sid] || 0) + amt;
    });
  });

  if (!entries.length) {
    document.getElementById("admin-users-table").innerHTML =
      '<div style="color:var(--text-muted);font-size:0.85rem;text-align:center;padding:2rem">참가자 없음</div>';
    return;
  }

  // 베팅 요약: 간식별 볼 합계
  const snackSummary = store.snacks
    .map((s) => {
      const total = totalBallsPerSnack[s.id] || 0;
      return `<span style="font-size:0.72rem;color:var(--text-muted)">${s.emoji}${total}</span>`;
    })
    .join(" ");

  document.getElementById("admin-users-table").innerHTML = `
    <!-- 헤더 -->
    <div style="display:grid;grid-template-columns:1fr 76px 76px 38px 48px;gap:0.3rem;
      padding:0.4rem 0.5rem;font-size:0.68rem;color:var(--text-muted);font-weight:800;
      border-bottom:1px solid var(--border);text-transform:uppercase;letter-spacing:0.05em">
      <div>닉네임</div>
      <div style="text-align:center">코인 ±</div><div style="text-align:center">볼 ±</div>
      <div style="text-align:center">베팅</div><div></div>
    </div>
    ${entries
      .map(([uid, u]) => {
        const displayNick = u.nick || uid;
        const betTotal = Object.values(u.bets || {}).reduce((a, b) => a + b, 0);
        const betDetail = store.snacks
          .filter((s) => (u.bets || {})[s.id])
          .map((s) => `${s.emoji}${u.bets[s.id]}`)
          .join(" ");
        const achBadges = typeof ACHIEVEMENTS !== "undefined"
          ? ACHIEVEMENTS.filter(a => (u.achievements || {})[a.id]).map(a => a.emoji).join("")
          : "";
        return `
        <div style="display:grid;grid-template-columns:1fr 76px 76px 38px 48px;gap:0.3rem;
          padding:0.55rem 0.5rem;border-bottom:1px solid var(--border);align-items:center"
          id="user-row-${uid}">
          <div>
            <div style="font-weight:800;font-size:0.88rem">${displayNick}${achBadges ? `<span style="font-size:0.78rem;margin-left:0.3rem;opacity:0.85">${achBadges}</span>` : ""}</div>
            ${betDetail ? `<div style="font-size:0.68rem;color:var(--text-muted);margin-top:0.1rem">${betDetail}</div>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:2px;justify-content:center">
            <input type="number" value="${u.coins || 0}" min="0"
              style="width:44px;padding:0.25rem 0.3rem;background:var(--surface2);border:1px solid var(--border);
                border-radius:6px;color:var(--text);font-size:0.8rem;text-align:center;outline:none"
              onchange="adminSetCoins('${uid}', this.value)">
            <button class="adj-btn" title="±조정" onclick="adminAdjustCoins('${uid}')">±</button>
          </div>
          <div style="display:flex;align-items:center;gap:2px;justify-content:center">
            <input type="number" value="${u.balls || 0}" min="0"
              style="width:44px;padding:0.25rem 0.3rem;background:var(--surface2);border:1px solid var(--border);
                border-radius:6px;color:var(--text);font-size:0.8rem;text-align:center;outline:none"
              onchange="adminSetBalls('${uid}', this.value)">
            <button class="adj-btn" title="±조정" onclick="adminAdjustBalls('${uid}')">±</button>
          </div>
          <div style="text-align:center;font-size:0.82rem;color:var(--accent)">${betTotal || "-"}</div>
          <div style="text-align:right">
            <button class="btn btn-danger btn-sm" style="padding:0.3rem 0.5rem;font-size:0.72rem"
              onclick="removeUser('${uid}')">삭제</button>
          </div>
        </div>`;
      })
      .join("")}
    <div style="padding:0.6rem 0.5rem;font-size:0.72rem;color:var(--text-muted)">
      베팅 현황: ${snackSummary || "없음"}
    </div>`;

  // 통계
  const totalCoins = entries.reduce((s, [, u]) => s + (u.coins || 0), 0);
  const totalBalls = entries.reduce((s, [, u]) => s + (u.balls || 0), 0);
  const totalBets = entries.reduce(
    (s, [, u]) => s + Object.values(u.bets || {}).reduce((a, b) => a + b, 0),
    0,
  );
  document.getElementById("admin-users-stats").innerHTML = `
    <div class="grid2" style="margin-bottom:0.75rem">
      <div class="stat-box"><div class="stat-val">${entries.length}</div><div class="stat-label">참가자</div></div>
      <div class="stat-box"><div class="stat-val" style="color:var(--coin)">${totalCoins}</div><div class="stat-label">총 잔여코인</div></div>
      <div class="stat-box"><div class="stat-val" style="color:var(--accent3)">${totalBalls}</div><div class="stat-label">총 볼</div></div>
      <div class="stat-box"><div class="stat-val" style="color:var(--accent)">${totalBets}</div><div class="stat-label">총 베팅볼</div></div>
    </div>`;
}

async function adminSetCoins(uid, val) {
  const n = parseInt(val);
  if (isNaN(n) || n < 0) return;
  const displayNick = store.users[uid]?.nick || uid;
  const prev = store.users[uid]?.coins || 0;
  if (n === prev) return;
  if (window._saveOverride) {
    store.users[uid].coins = n;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    if (typeof logAdminAction === "function")
      await logAdminAction("coin_set", `${displayNick}: 🪙 ${prev} → ${n}`);
    toast(`${displayNick} 코인 → ${n}`, "success");
    renderAdminUsers();
    return;
  }
  // 낙관적 업데이트 (UI 즉시 반영)
  if (store.users[uid]) store.users[uid].coins = n;
  renderAdminUsers();
  try {
    const txResult = await window._runTransaction(
      dbRef("store/users/" + uid),
      (userData) => {
        if (!userData) return;
        userData.coins = n;
        return userData;
      }
    );
    if (!txResult.committed) throw new Error("트랜잭션 실패");
    if (typeof logAdminAction === "function")
      await logAdminAction("coin_set", `${displayNick}: 🪙 ${prev} → ${n}`);
    toast(`${displayNick} 코인 → ${n}`, "success");
  } catch (err) {
    toast(err.message || "코인 설정 실패", "error");
  }
}

async function adminSetBalls(uid, val) {
  const n = parseInt(val);
  if (isNaN(n) || n < 0) return;
  const displayNick = store.users[uid]?.nick || uid;
  const prev = store.users[uid]?.balls || 0;
  if (n === prev) return;
  if (window._saveOverride) {
    store.users[uid].balls = n;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
    if (typeof logAdminAction === "function")
      await logAdminAction("balls_set", `${displayNick}: 🎳 ${prev} → ${n}`);
    toast(`${displayNick} 볼 → ${n}`, "success");
    renderAdminUsers();
    return;
  }
  // 낙관적 업데이트 (UI 즉시 반영)
  if (store.users[uid]) store.users[uid].balls = n;
  renderAdminUsers();
  try {
    const txResult = await window._runTransaction(
      dbRef("store/users/" + uid),
      (userData) => {
        if (!userData) return;
        userData.balls = n;
        return userData;
      }
    );
    if (!txResult.committed) throw new Error("트랜잭션 실패");
    if (typeof logAdminAction === "function")
      await logAdminAction("balls_set", `${displayNick}: 🎳 ${prev} → ${n}`);
    toast(`${displayNick} 볼 → ${n}`, "success");
  } catch (err) {
    toast(err.message || "볼 설정 실패", "error");
  }
}
