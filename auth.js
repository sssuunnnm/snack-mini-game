// ============================
//  AUTH
// ============================
function toggleEmailField() {
  const nick = document.getElementById("login-nick").value.trim();
  const isAdmin = nick === "관리자";
  document.getElementById("email-field").style.display = isAdmin
    ? "block"
    : "none";
  document.getElementById("pw-label").textContent = isAdmin
    ? "비밀번호"
    : "비밀번호 (숫자 4자리)";
  document.getElementById("login-pw").inputMode = isAdmin ? "text" : "numeric";
}

async function loginOrRegister() {
  const nick = document.getElementById("login-nick").value.trim();
  const pw = document.getElementById("login-pw").value.trim();

  if (!nick) {
    toast("닉네임을 입력해주세요", "error");
    return;
  }

  // ── 관리자 로그인 (Firebase email 인증, currentUser = null 유지) ──
  if (nick === "관리자") {
    const email = document.getElementById("login-email").value.trim();
    if (!email) { toast("이메일을 입력해주세요", "error"); return; }
    if (!pw)    { toast("비밀번호를 입력해주세요", "error"); return; }
    try {
      await window._signIn(window._auth, email, pw);
      // 관리자 권한으로 전환됐으니 실시간 관리자 로그를 구독한다.
      if (typeof startAdminLogsSync === "function") startAdminLogsSync();
      watchPresence(); // 관리자: 온라인 현황 구독 (presence 쓰기는 안 함)
      showPage("admin");
      renderAdmin();
    } catch (e) {
      toast("이메일 또는 비밀번호 오류", "error");
    }
    return;
  }

  // ── 일반 사용자 로그인 / 등록 ──
  if (!/^\d{4}$/.test(pw)) {
    toast("비밀번호는 숫자 4자리입니다", "error");
    return;
  }

  // 인증 초기화가 아직 안 끝났으면 잠시 기다린다 (네트워크 느릴 때 첫 방문 케이스)
  let uid = window._anonUid;
  if (!uid && window._authReady) {
    const btn = document.querySelector('button[onclick*="loginOrRegister"]');
    if (btn) {
      btn.disabled = true;
      const prevLabel = btn.textContent;
      btn.textContent = "인증 준비 중…";
      try {
        await Promise.race([
          window._authReady,
          new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000)),
        ]);
      } catch (_) {}
      btn.disabled = false;
      btn.textContent = prevLabel;
    } else {
      try {
        await Promise.race([
          window._authReady,
          new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000)),
        ]);
      } catch (_) {}
    }
    uid = window._anonUid;
  }
  if (!uid) {
    toast("인증 준비가 아직 끝나지 않았어요. 잠시 후 다시 시도해주세요.", "error");
    return;
  }

  // ① 이 기기(UID)로 이미 등록된 계정이 있는 경우
  if (store.users[uid]) {
    const u = store.users[uid];
    if (u.pw !== pw) {
      toast("비밀번호가 틀렸어요", "error");
      return;
    }
    currentUser = uid;
    currentNick = u.nick;
    // 입력한 닉네임이 저장된 닉네임과 다를 때 안내
    if (nick !== u.nick) {
      toast(`이 기기의 계정으로 로그인됩니다: ${u.nick}`, "");
    }
    _afterLogin(u);
    return;
  }

  // ② v2.0 호환: 닉네임 키로 저장된 기존 데이터가 있는 경우 → 마이그레이션
  if (store.users[nick]) {
    const legacy = store.users[nick];
    if (legacy.pw !== pw) {
      toast("비밀번호가 틀렸어요", "error");
      return;
    }
    // 기존 데이터를 UID 키로 이전, nick 필드 추가
    const migratedUser = { ...legacy, nick };
    currentUser = uid;
    currentNick = nick;
    if (window._saveOverride) {
      store.users[uid] = migratedUser;
      delete store.users[nick];
      localStorage.setItem("snackbet_store", JSON.stringify(store));
    } else {
      // 원자적으로 새 키 쓰기 + 구 키 삭제
      await window._update(dbRef("store/users"), { [uid]: migratedUser, [nick]: null });
    }
    toast(`기존 계정을 이 기기에 연결했어요 (${nick})`, "success");
    _afterLogin(migratedUser);
    return;
  }

  // ③ 완전히 새 계정 — 초대코드 검증
  const savedCode = store.settings?.inviteCode;
  if (savedCode) {
    const inviteInput = document.getElementById("login-invite")?.value.trim() || "";
    if (inviteInput !== savedCode) {
      toast("초대코드가 올바르지 않아요", "error");
      return;
    }
  }

  // 닉네임 중복 검사
  const nickTaken = Object.values(store.users).some((u) => u.nick === nick);
  if (nickTaken) {
    toast("이미 사용 중인 닉네임이에요", "error");
    return;
  }

  // 새 계정 생성
  const newUser = {
    nick,
    pw,
    coins: 0,
    balls: 0,
    surveyed: false,
    bets: {},
    hjBets: {},
  };
  currentUser = uid;
  currentNick = nick;
  if (window._saveOverride) {
    store.users[uid] = newUser;
    localStorage.setItem("snackbet_store", JSON.stringify(store));
  } else {
    await window._set(dbRef("store/users/" + uid), newUser);
  }
  showFortunePage();
}

// 로그인 완료 후 페이지 이동 + presence 시작
function _afterLogin(u) {
  startPresence(currentUser, currentNick); // onDisconnect 등록 + presence 기록
  watchPresence();                          // presence/ 구독 → 온라인 현황 유지
  if (typeof applyGameToggleVisibility === "function") applyGameToggleVisibility();
  if (!u.surveyed) showFortunePage();
  else {
    showPage("main");
    renderMain();
  }
}
