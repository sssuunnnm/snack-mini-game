// ============================
//  DATA STORE
// ============================
// 기본 게임 토글 — 기존 게임은 ON, 미구현 게임은 OFF
const DEFAULT_GAME_TOGGLES = {
  snack: true,
  holdjak: true,
  slot: true,
  hilo: true,
  blackjack: true,
  claw: true,
  plinko: true,
  tournament: true,
  roulette: false,
  horserace: false,
  lottery: false,
  stock: false,
};

let store = {
  bettingOpen: true,
  surveyQuestions: [],
  snacks: [],
  users: {},
  holdjak: {
    round: 1,
    open: false,
    result: null,
    pendingResult: null,
    openedAt: null,
    history: [],
    schedule: {
      enabled: false,
      startHour: 18,
      startMin: 0,
      endHour: 22,
      endMin: 0,
    },
  },
  slot: { lastPlayed: {} },
  tournament: { status: "idle" },
  jackpot: null,
  exchange: { startedAt: null, intervalMin: 10, rates: [100, 200, 500] },
  gameToggles: { ...DEFAULT_GAME_TOGGLES },
  roulette: { history: [] },
  horserace: {
    round: 0,
    status: "idle",
    horses: [],
    winner: null,
    history: [],
    schedule: {
      enabled: false,
      startHour: 18,
      startMin: 0,
      endHour: 22,
      endMin: 0,
      intervalMin: 30,
    },
  },
  lottery: {
    round: 0,
    status: "idle",
    numbers: [],
    payouts: { 6: 500, 5: 50, 4: 10, 3: 3 },
    ticketPrice: 5,
    history: [],
    schedule: {
      enabled: false,
      startHour: 18,
      startMin: 0,
      endHour: 22,
      endMin: 0,
      intervalMin: 30,
    },
  },
  stockMarket: { assets: [], lastUpdated: null, volatility: 0.15 },
  settings: {
    inviteCode: "",
    // 전역 운영 시간대 — 모든 자동 운영 게임(경마/복권/홀짝/베팅)이 공유한다.
    // 라운드 주기(intervalMin)·라운드 길이는 게임별 설정에 그대로 남는다.
    operatingHours: {
      enabled: false,
      startHour: 18,
      startMin: 0,
      endHour: 22,
      endMin: 0,
    },
    bettingSchedule: {
      enabled: false,
      startHour: 9,
      startMin: 0,
      endHour: 21,
      endMin: 0,
    },
  },
};

// 게임 ON/OFF 조회 헬퍼 — store.gameToggles에 키가 없으면 기본값 사용
function isGameOn(key) {
  const t = store.gameToggles || {};
  if (t[key] === undefined) return DEFAULT_GAME_TOGGLES[key] !== false;
  return !!t[key];
}

// 베팅 오픈 상태 — 전역 운영시간이 켜져 있고 베팅 참여 토글이 ON이면
// 운영 시간대 안일 때만 오픈. 그 외에는 관리자 수동 토글(bettingOpen)을 따른다.
function isBettingOpen() {
  const bet = store.settings?.bettingSchedule;
  if (bet?.enabled && typeof isOperatingNow === "function" && isOperatingEnabled()) {
    return isOperatingNow();
  }
  return !!store.bettingOpen;
}

let currentUser = null; // Firebase anonymous UID — DB 키
let currentNick = null; // 표시용 닉네임
let _unsub = null;

// ============================
//  FIREBASE
// ============================
function waitFirebase(cb) {
  if (window._firebaseReady) cb();
  else window.addEventListener("firebaseReady", cb, { once: true });
}

function dbRef(path) {
  return window._ref(window._db, path);
}

async function saveStore() {
  await window._set(dbRef("store"), store);
}

function checkFirebaseConfig() {
  if (typeof window._db === "undefined") return false;
  try {
    const url = window._db.app.options.databaseURL;
    if (!url || url.includes("YOUR_PROJECT")) return false;
  } catch (e) {
    return false;
  }
  return true;
}

function startSync() {
  if (_unsub) _unsub();
  _unsub = window._onValue(dbRef("store"), (snap) => {
    const val = snap.val();
    if (!val) return;

    const prevHjOpen = store.holdjak?.open;

    store = val;
    store.users = store.users || {};
    store.snacks = val.snacks
      ? Array.isArray(val.snacks)
        ? val.snacks
        : Object.values(val.snacks)
      : [];
    store.surveyQuestions = val.surveyQuestions
      ? Array.isArray(val.surveyQuestions)
        ? val.surveyQuestions
        : Object.values(val.surveyQuestions)
      : [];
    store.holdjak = val.holdjak || {
      round: 1,
      open: false,
      result: null,
      pendingResult: null,
      openedAt: null,
      history: [],
    };
    if (!store.holdjak.schedule) {
      store.holdjak.schedule = {
        enabled: false,
        startHour: 18,
        startMin: 0,
        endHour: 22,
        endMin: 0,
      };
    }
    store.slot = val.slot || { lastPlayed: {} };
    store.tournament = val.tournament || { status: "idle" };
    store.jackpot = val.jackpot || null;
    store.exchange = val.exchange || {
      startedAt: null,
      intervalMin: 10,
      rates: [100, 200, 500],
    };
    store.gameToggles = { ...DEFAULT_GAME_TOGGLES, ...(val.gameToggles || {}) };
    store.roulette = val.roulette || { history: [] };
    if (!Array.isArray(store.roulette.history) && store.roulette.history) {
      store.roulette.history = Object.values(store.roulette.history);
    }
    if (!store.roulette.history) store.roulette.history = [];
    store.horserace = val.horserace || {
      round: 0,
      status: "idle",
      horses: [],
      winner: null,
      history: [],
    };
    if (!store.horserace.schedule) {
      store.horserace.schedule = {
        enabled: false,
        startHour: 18,
        startMin: 0,
        endHour: 22,
        endMin: 0,
        intervalMin: 30,
      };
    }
    store.lottery = val.lottery || {
      round: 0,
      status: "idle",
      numbers: [],
      payouts: { 6: 500, 5: 50, 4: 10, 3: 3 },
      ticketPrice: 5,
      history: [],
    };
    if (!store.lottery.schedule) {
      store.lottery.schedule = {
        enabled: false,
        startHour: 18,
        startMin: 0,
        endHour: 22,
        endMin: 0,
        intervalMin: 30,
      };
    }
    store.stockMarket = val.stockMarket || {
      assets: [],
      lastUpdated: null,
      volatility: 0.15,
    };
    store.settings = val.settings || { inviteCode: "" };
    if (!store.settings.operatingHours) {
      store.settings.operatingHours = {
        enabled: false,
        startHour: 18,
        startMin: 0,
        endHour: 22,
        endMin: 0,
      };
    }
    if (!store.settings.bettingSchedule) {
      store.settings.bettingSchedule = {
        enabled: false,
        startHour: 9,
        startMin: 0,
        endHour: 21,
        endMin: 0,
      };
    }

    if (store.holdjak.open && store.holdjak.openedAt) {
      if (!prevHjOpen) {
        hjCountdownRunning = false;
        if (hjCountdownTimer) {
          clearInterval(hjCountdownTimer);
          hjCountdownTimer = null;
        }
      }
      startCountdown();
    } else {
      if (hjCountdownTimer) {
        clearInterval(hjCountdownTimer);
        hjCountdownTimer = null;
      }
      hjCountdownRunning = false;
    }

    // 경마 라운드 결과 알림 (페이지 활성 여부와 무관하게 toast)
    if (typeof notifyHorseraceResultIfNew === "function") {
      notifyHorseraceResultIfNew();
    }
    // 주식 상장폐지 알림
    if (typeof notifyStockDelistIfNew === "function") {
      notifyStockDelistIfNew();
    }

    const active = document.querySelector(".page.active");
    if (!active) return;
    const id = active.id;

    if (currentUser) {
      const coins = store.users[currentUser]?.coins ?? 0;
      if (coins < 10 && id !== "page-rescue") {
        showTab("rescue");
        return;
      }
    }

    if (currentUser) {
      if (id === "page-main") renderMain();
      else if (id === "page-my") renderMy();
      else if (id === "page-holdjak") renderHoldjak();
      else if (id === "page-slot") renderSlot();
      else if (id === "page-hilo") renderHilo();
      else if (id === "page-blackjack") renderBlackjack();
      else if (id === "page-claw") renderClaw();
      else if (id === "page-plinko") renderPlinko();
      else if (id === "page-tournament") {
        renderTournament();
        checkTournamentTurn();
      } else if (id === "page-exchange") renderExchange();
      else if (id === "page-rescue") renderRescue();
      else if (id === "page-roulette") renderRoulette();
      else if (id === "page-horserace") renderHorserace();
      else if (id === "page-lottery") renderLottery();
      else if (id === "page-stock") renderStock();
      else if (id === "page-raffle" && typeof renderRaffle === "function") renderRaffle();
    }
    if (id === "page-admin") renderAdmin();

    checkJackpotBanner();
    if (typeof applyGameToggleVisibility === "function") applyGameToggleVisibility();
    if (typeof checkAchievements === "function") checkAchievements().catch(() => {});
  });
}

// ============================
//  NOTICES SYNC (root level, store와 별도)
// ============================
let _noticesUnsub = null;
window._notices = {};

function startNoticesSync() {
  if (_noticesUnsub) return;
  _noticesUnsub = window._onValue(dbRef("notices"), (snap) => {
    window._notices = snap.val() || {};
    if (typeof renderNoticeBanner === "function") renderNoticeBanner();
    const active = document.querySelector(".page.active");
    if (active?.id === "page-admin" && typeof renderNoticeSection === "function") {
      renderNoticeSection();
    }
  });
}

// ============================
//  ADMIN LOGS SYNC (root level, store와 별도)
// ============================
let _adminLogsUnsub = null;
window._adminLogs = {};

function startAdminLogsSync() {
  // 인증 상태가 바뀌면(익명 → 관리자 이메일) 권한이 달라지므로
  // 기존 구독을 정리하고 새 토큰으로 재구독한다.
  if (_adminLogsUnsub) {
    try { _adminLogsUnsub(); } catch (_) {}
    _adminLogsUnsub = null;
  }
  // 로그가 누적돼도 전송량이 커지지 않도록 최근 50건만 구독한다.
  // logId가 Date.now() 접두사라 키 정렬 = 시간순 → 별도 인덱스 불필요.
  const logsRef =
    typeof window._query === "function"
      ? window._query(dbRef("adminLogs"), window._orderByKey(), window._limitToLast(50))
      : dbRef("adminLogs");
  _adminLogsUnsub = window._onValue(
    logsRef,
    (snap) => {
      window._adminLogs = snap.val() || {};
      const active = document.querySelector(".page.active");
      if (active?.id === "page-admin" && typeof renderAdminLogs === "function") {
        renderAdminLogs();
      }
    },
    (err) => {
      // 익명 유저는 adminLogs 읽기 권한이 없음 → 구독 취소됨. 관리자 로그인 후 재구독된다.
      _adminLogsUnsub = null;
      console.debug("[adminLogs] sync unavailable:", err?.message);
    }
  );
}

// ============================
//  FIREBASE INIT
// ============================
window.addEventListener("DOMContentLoaded", () => {
  // 인증 초기화 완료를 기다릴 수 있는 공용 Promise
  // (login 입력 화면이 너무 빨리 떴을 때 _anonUid 준비 전 submit 막기 위함)
  let _authReadyResolve;
  window._authReady = new Promise((resolve) => {
    _authReadyResolve = resolve;
  });

  waitFirebase(async () => {
    if (!checkFirebaseConfig()) {
      useFallback();
      _authReadyResolve();
      return;
    }
    // 익명 로그인으로 브라우저 고유 UID 확보 (다중 계정 방지)
    // Firebase 익명 세션은 IndexedDB에서 비동기로 복원되므로,
    // onAuthStateChanged의 첫 콜백을 기다려야 한다. 직접 currentUser를 보면
    // 항상 null로 보여 새로고침마다 새 UID가 발급되는 문제가 생긴다.
    try {
      const restored = await new Promise((resolve) => {
        const unsub = window._onAuthStateChanged(window._auth, (u) => {
          unsub();
          resolve(u);
        });
      });
      if (restored && restored.isAnonymous) {
        window._anonUid = restored.uid; // 기존 익명 UID 재사용
      } else {
        // 세션 없음(첫 방문) 또는 관리자 세션이 남아있는 경우 → 새 익명 로그인
        const cred = await window._signInAnon(window._auth);
        window._anonUid =
          cred?.user?.uid || window._auth.currentUser?.uid || null;
      }
    } catch (e) {
      console.warn("[auth] 익명 로그인 실패:", e);
      window._anonUid = null;
    }
    _authReadyResolve();
    startSync();
    startNoticesSync();
    // adminLogs 구독은 관리자 이메일 로그인 직후(auth.js)에 시작한다.
    // 익명 인증 상태에서는 읽기 권한이 없어 구독이 즉시 취소되기 때문.
    if (typeof startRafflesSync === "function") startRafflesSync();
    if (typeof startAutoScheduler === "function") startAutoScheduler();
  });
});

function useFallback() {
  const saved = JSON.parse(localStorage.getItem("snackbet_store") || "null");
  if (saved) {
    store = saved;
    // 기본 토글 채우기 (구버전 저장 데이터 호환)
    store.gameToggles = { ...DEFAULT_GAME_TOGGLES, ...(saved.gameToggles || {}) };
    store.settings = saved.settings || { inviteCode: "" };
  } else {
    store = {
      bettingOpen: true,
      surveyQuestions: [
        { id: 1, text: "오늘 아침밥을 먹었나요?", type: "yesno", answer: "예" },
        { id: 2, text: "지금 배가 고프신가요?", type: "yesno", answer: "예" },
      ],
      snacks: [
        { id: 1, name: "마카롱", emoji: "🧁", count: 3 },
        { id: 2, name: "쿠키", emoji: "🍪", count: 5 },
      ],
      users: {},
      holdjak: {
        round: 1,
        open: false,
        result: null,
        pendingResult: null,
        openedAt: null,
        history: [],
      },
      slot: { lastPlayed: {} },
      tournament: { status: "idle" },
      jackpot: null,
      exchange: { startedAt: null, intervalMin: 10, rates: [100, 200, 500] },
      gameToggles: { ...DEFAULT_GAME_TOGGLES },
      settings: { inviteCode: "" },
    };
    localStorage.setItem("snackbet_store", JSON.stringify(store));
  }
  // 로컬 모드에서도 전역 운영시간 기본값 보정 (관리자 편집/배너용)
  if (!store.settings) store.settings = { inviteCode: "" };
  if (!store.settings.operatingHours) {
    store.settings.operatingHours = {
      enabled: false,
      startHour: 18,
      startMin: 0,
      endHour: 22,
      endMin: 0,
    };
  }
  // Firebase 없는 환경에서는 localStorage에서 UID 복원 (또는 신규 생성)
  let uid = localStorage.getItem("snackbet_uid");
  if (!uid) {
    uid = "local_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
    localStorage.setItem("snackbet_uid", uid);
  }
  window._anonUid = uid;
  window._saveOverride = true;

  // notices 복원 (localStorage)
  const savedNotices = JSON.parse(
    localStorage.getItem("snackbet_notices") || "null"
  );
  window._notices = savedNotices || {};
  if (typeof renderNoticeBanner === "function") renderNoticeBanner();

  // adminLogs 복원 (localStorage)
  const savedLogs = JSON.parse(
    localStorage.getItem("snackbet_adminLogs") || "null"
  );
  window._adminLogs = savedLogs || {};

  // raffles 복원 (localStorage)
  if (typeof startRafflesSync === "function") startRafflesSync();
}

// ============================
//  PRESENCE
// ============================
window._onlinePresence = {}; // { uid: { nick, lastActive } } — 실시간 온라인 현황

let _presenceConnUnsub = null; // .info/connected 리스너 해제 함수
let _presenceWatchUnsub = null; // presence/ 전체 리스너 해제 함수
let _heartbeatTimer = null;

/**
 * 로그인 후 호출. Firebase .info/connected 를 감시해
 * 연결될 때마다 onDisconnect + presence 쓰기를 수행한다.
 * 30초마다 lastActive를 갱신(하트비트)해 비정상 종료를 감지한다.
 */
function startPresence(uid, nick) {
  if (window._saveOverride) return; // fallback 모드: 건너뜀

  const connRef = dbRef(".info/connected");
  const presRef = dbRef(`presence/${uid}`);

  // 기존 리스너·타이머 정리
  if (_presenceConnUnsub) { _presenceConnUnsub(); _presenceConnUnsub = null; }
  if (_heartbeatTimer) { clearInterval(_heartbeatTimer); _heartbeatTimer = null; }

  // Firebase 연결 상태 감시
  // .info/connected 가 true 가 될 때마다 (최초 연결, 재연결 포함) 실행
  _presenceConnUnsub = window._onValue(connRef, async (snap) => {
    if (!snap.val()) return; // 아직 오프라인 — 대기

    try {
      // ① 먼저 disconnect 핸들러 등록 (서버가 먼저 알아야 함)
      await window._onDisconnect(presRef).remove();
      // ② 온라인 presence 기록
      await window._set(presRef, { nick, lastActive: Date.now() });
    } catch (e) {
      console.warn("[presence] 쓰기 실패:", e);
    }
  });

  // 하트비트: 30초마다 lastActive 갱신 (비정상 종료 감지용)
  _heartbeatTimer = setInterval(() => {
    if (window._auth?.currentUser) {
      window._update(presRef, { lastActive: Date.now() }).catch(() => {});
    }
  }, 30_000);
}

/**
 * presence/ 노드 전체를 구독해 window._onlinePresence 를 최신 상태로 유지한다.
 * board 페이지와 admin 페이지가 열려 있으면 자동으로 다시 렌더링한다.
 * 중복 호출 안전 (이미 구독 중이면 재호출 무시).
 */
function watchPresence() {
  if (_presenceWatchUnsub) return;

  _presenceWatchUnsub = window._onValue(dbRef("presence"), (snap) => {
    window._onlinePresence = snap.val() || {};

    const active = document.querySelector(".page.active");
    if (!active) return;
    if (active.id === "page-my") renderMy();
    if (active.id === "page-admin") renderAdmin();
  });
}

/**
 * 로그아웃 시 호출 (현재 로그아웃 기능은 없으나 향후 확장용).
 * onDisconnect 핸들러는 Firebase 서버에 이미 등록돼 있으므로
 * 브라우저가 닫히면 자동으로 presence 가 삭제된다.
 */
function stopPresence() {
  if (_presenceConnUnsub) { _presenceConnUnsub(); _presenceConnUnsub = null; }
  if (_presenceWatchUnsub) { _presenceWatchUnsub(); _presenceWatchUnsub = null; }
  if (_heartbeatTimer) { clearInterval(_heartbeatTimer); _heartbeatTimer = null; }
}

const _origSaveStore = saveStore;
window._patchedSave = async function () {
  if (window._saveOverride) {
    localStorage.setItem("snackbet_store", JSON.stringify(store));
  } else {
    await saveStore();
  }
};