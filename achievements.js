// ============================
//  ACHIEVEMENTS
// ============================

const ACHIEVEMENTS = [
  {
    id: 'firstGame',
    emoji: '👶',
    name: '첫 걸음',
    desc: '아무 게임 1번 참여하기',
    reward: 100,
  },
  {
    id: 'allGames',
    emoji: '🍽️',
    name: '잡식가',
    desc: '5가지 다른 게임 참여하기',
    reward: 300,
  },
  {
    id: 'slotBig',
    emoji: '💥',
    name: '운빨왕',
    desc: '슬롯에서 5배율 이상 1회 달성',
    reward: 250,
  },
  {
    id: 'hjStreak',
    emoji: '🔥',
    name: '꾼',
    desc: '홀짝 3연속 맞추기',
    reward: 400,
  },
  {
    id: 'richGuy',
    emoji: '💰',
    name: '도박사',
    desc: '코인 100개 이상 보유하기',
    reward: 200,
  },
  {
    id: 'lotteryFan',
    emoji: '🎟️',
    name: '올인',
    desc: '복권 5장 구매하기',
    reward: 150,
  },
];

const _ACH_GAME_KEYS = ['holdjak', 'slot', 'lottery', 'roulette', 'horserace', 'stock', 'tournament'];

// 홀짝 스트릭 중복처리 방지 (세션 로컬)
let _hjLastProcessedRound = 0;

// ============================
//  GAME PLAYED MARKER
// ============================
function markGamePlayed(gameKey) {
  if (!currentUser || window._saveOverride) return;
  const u = store.users[currentUser];
  if (!u || (u.gamesPlayed || {})[gameKey]) return;
  window._update(dbRef(`store/users/${currentUser}/gamesPlayed`), { [gameKey]: true }).catch(() => {});
}

// ============================
//  ACHIEVEMENT CHECK (store sync 후 호출)
// ============================
async function checkAchievements() {
  if (!currentUser) return;
  const u = store.users[currentUser];
  if (!u) return;
  const claimed = u.achievements || {};

  // 첫 걸음
  if (!claimed.firstGame) {
    const gp = u.gamesPlayed || {};
    if (
      (u.slotSpinCount || 0) > 0 ||
      Object.keys(u.hjBets || {}).length > 0 ||
      Object.keys(u.lotteryTickets || {}).length > 0 ||
      Object.keys(gp).length > 0
    ) {
      await awardAchievement('firstGame');
    }
  }

  // 잡식가
  if (!claimed.allGames) {
    const gp = u.gamesPlayed || {};
    const played = new Set();
    if ((u.slotSpinCount || 0) > 0) played.add('slot');
    if (Object.keys(u.hjBets || {}).length > 0) played.add('holdjak');
    if (Object.keys(u.lotteryTickets || {}).length > 0) played.add('lottery');
    _ACH_GAME_KEYS.forEach(k => { if (gp[k]) played.add(k); });
    if (played.size >= 5) await awardAchievement('allGames');
  }

  // 운빨왕
  if (!claimed.slotBig && u.slotBigWin) {
    await awardAchievement('slotBig');
  }

  // 도박사
  if (!claimed.richGuy && (u.coins || 0) >= 100) {
    await awardAchievement('richGuy');
  }

  // 올인
  if (!claimed.lotteryFan) {
    const totalTickets = Object.values(u.lotteryTickets || {})
      .reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
    if (totalTickets >= 5) await awardAchievement('lotteryFan');
  }

  // 꾼
  if (!claimed.hjStreak) await _checkHjStreakAsync(u);

  if (document.getElementById('page-achievements')?.classList.contains('active')) {
    renderAchievements();
  }
}

// ============================
//  홀짝 스트릭 (비동기 트랜잭션)
// ============================
async function _checkHjStreakAsync(u) {
  const hj = store.holdjak;
  if (!hj || !hj.result || !hj.round) return;
  if (hj.round <= _hjLastProcessedRound) return;
  _hjLastProcessedRound = hj.round;
  if (window._saveOverride) return;

  const round = hj.round;
  const result = hj.result;

  try {
    const tx = await window._runTransaction(
      dbRef('store/users/' + currentUser),
      (userData) => {
        if (!userData) return;
        if ((userData.hjStreakCheckedRound || 0) >= round) return;
        userData.hjStreakCheckedRound = round;
        const myBet = (userData.hjBets || {})[round] || null;
        const won = myBet && myBet.choice === result;
        userData.hjWinStreak = won ? (userData.hjWinStreak || 0) + 1 : 0;
        return userData;
      }
    );
    if (!tx.committed) return;
    const newStreak = tx.snapshot.val()?.hjWinStreak || 0;
    if (newStreak >= 3 && !(store.users[currentUser]?.achievements?.hjStreak)) {
      await awardAchievement('hjStreak');
    }
  } catch (_) {}
}

// ============================
//  AWARD (Firebase Transaction)
// ============================
async function awardAchievement(id) {
  if (window._saveOverride) return;
  const ach = ACHIEVEMENTS.find(a => a.id === id);
  if (!ach) return;

  try {
    const tx = await window._runTransaction(
      dbRef('store/users/' + currentUser),
      (userData) => {
        if (!userData) return;
        if (userData.achievements?.[id]) return; // 이미 수령 → abort
        userData.achievements = userData.achievements || {};
        userData.achievements[id] = true;
        userData.coins = (userData.coins || 0) + ach.reward;
        userData.totalCoins = (userData.totalCoins || 0) + ach.reward;
        return userData;
      }
    );
    if (tx.committed) {
      toast(`🏅 업적 달성! ${ach.emoji} ${ach.name} +${ach.reward}🪙`, 'success');
    }
  } catch (_) {}
}

// ============================
//  RENDER
// ============================
function renderAchievements() {
  const el = document.getElementById('achievements-content');
  if (!el) return;

  const u = store.users[currentUser];
  if (!u) return;

  const claimed = u.achievements || {};
  const gp = u.gamesPlayed || {};

  const played = new Set();
  if ((u.slotSpinCount || 0) > 0) played.add('slot');
  if (Object.keys(u.hjBets || {}).length > 0) played.add('holdjak');
  if (Object.keys(u.lotteryTickets || {}).length > 0) played.add('lottery');
  _ACH_GAME_KEYS.forEach(k => { if (gp[k]) played.add(k); });

  const totalTickets = Object.values(u.lotteryTickets || {})
    .reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);

  const progress = {
    firstGame: played.size > 0 ? 1 : 0,
    allGames: played.size,
    slotBig: u.slotBigWin ? 1 : 0,
    hjStreak: Math.min(u.hjWinStreak || 0, 3),
    richGuy: Math.min(u.coins || 0, 100),
    lotteryFan: Math.min(totalTickets, 5),
  };
  const maxVal = { firstGame: 1, allGames: 5, slotBig: 1, hjStreak: 3, richGuy: 100, lotteryFan: 5 };

  const claimedCount = ACHIEVEMENTS.filter(a => claimed[a.id]).length;
  const totalReward = ACHIEVEMENTS.filter(a => claimed[a.id]).reduce((s, a) => s + a.reward, 0);

  el.innerHTML = `
    <div class="card" style="text-align:center">
      <div style="font-size:0.78rem;color:var(--text-muted)">달성 현황</div>
      <div style="font-family:'Jua',sans-serif;font-size:2rem;margin:0.25rem 0">
        ${claimedCount} <span style="color:var(--text-muted);font-size:1.2rem">/ ${ACHIEVEMENTS.length}</span>
      </div>
      <div style="font-size:0.82rem;color:${claimedCount > 0 ? 'var(--coin)' : 'var(--text-muted)'}">
        ${claimedCount > 0 ? `🪙 총 ${totalReward} 코인 획득` : '게임에 참여해서 업적을 달성해보세요!'}
      </div>
    </div>
    ${ACHIEVEMENTS.map(ach => {
      const done = !!claimed[ach.id];
      const cur = progress[ach.id] || 0;
      const max = maxVal[ach.id] || 1;
      const pct = Math.min(100, Math.round((cur / max) * 100));
      return `
        <div class="card achievement-card${done ? ' achievement-done' : ''}">
          <div style="display:flex;align-items:center;gap:0.75rem">
            <div class="achievement-emoji${done ? ' achievement-emoji-done' : ''}">${ach.emoji}</div>
            <div style="flex:1;min-width:0">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.3rem">
                <div style="font-weight:800;font-size:0.95rem">${ach.name}</div>
                <div style="font-size:0.82rem;color:var(--coin);font-weight:700;white-space:nowrap">+${ach.reward}🪙</div>
              </div>
              <div style="font-size:0.78rem;color:var(--text-muted);margin:0.15rem 0 0.35rem">${ach.desc}</div>
              ${done
                ? '<div style="font-size:0.78rem;color:var(--accent3);font-weight:700">✅ 달성 완료</div>'
                : `<div class="achievement-bar"><div class="achievement-bar-fill" style="width:${pct}%"></div></div>
                   <div style="font-size:0.7rem;color:var(--text-muted);margin-top:0.2rem">${cur} / ${max}</div>`
              }
            </div>
          </div>
        </div>`;
    }).join('')}
  `;
}

// ============================
//  ADMIN PANEL
// ============================
function renderAdminAchievementsPanel() {
  const el = document.getElementById('admin-achievements-panel');
  if (!el) return;

  const users = Object.values(store.users || {});
  if (!users.length) {
    el.innerHTML = '<div style="font-size:0.82rem;color:var(--text-muted)">참가자 없음</div>';
    return;
  }

  // 업적별 달성 인원 집계
  const counts = {};
  ACHIEVEMENTS.forEach(a => { counts[a.id] = 0; });
  users.forEach(u => {
    const claimed = u.achievements || {};
    ACHIEVEMENTS.forEach(a => { if (claimed[a.id]) counts[a.id]++; });
  });

  el.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.4rem">
      ${ACHIEVEMENTS.map(a => {
        const n = counts[a.id];
        const pct = Math.round((n / users.length) * 100);
        return `
          <div style="background:var(--surface2);border-radius:10px;padding:0.5rem 0.65rem">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.25rem">
              <div style="font-size:0.82rem;font-weight:800">${a.emoji} ${a.name}</div>
              <div style="font-size:0.78rem;color:${n > 0 ? 'var(--accent3)' : 'var(--text-muted)'};font-weight:700">${n}명</div>
            </div>
            <div style="height:4px;background:var(--surface);border-radius:2px;overflow:hidden">
              <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--accent3),var(--accent2));border-radius:2px;transition:width 0.4s"></div>
            </div>
          </div>`;
      }).join('')}
    </div>
    <div style="margin-top:0.5rem;font-size:0.72rem;color:var(--text-muted);text-align:right">
      전체 ${users.length}명 기준
    </div>
  `;
}
