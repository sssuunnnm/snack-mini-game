// ============================
//  ACHIEVEMENTS
// ============================
// 각 업적은 cur(u)/max로 진행도를 표현하고, cur >= max면 자동 달성.
// 모든 판정은 게임들이 이미 쌓고 있는 유저 카운터로만 계산 (게임 파일 수정 불필요).

const ACH_TIERS = [
  { key: 'beginner', label: '초급', emoji: '🌱' },
  { key: 'intermediate', label: '중급', emoji: '⚡' },
  { key: 'advanced', label: '상급', emoji: '👑' },
];

// 복권 누적 구매 장수
function _lotteryTicketCount(u) {
  return Object.values(u.lotteryTickets || {})
    .reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
}

// 참여한 게임 종류 집합 (각 게임의 고유 카운터로 판별)
function _playedGames(u) {
  const gp = u.gamesPlayed || {};
  const s = new Set();
  if ((u.slotSpinCount || 0) > 0) s.add('slot');
  if (Object.keys(u.hjBets || {}).length > 0) s.add('holdjak');
  if (_lotteryTicketCount(u) > 0) s.add('lottery');
  if ((u.clawDrawCount || 0) > 0) s.add('claw');
  if ((u.plinkoDropCount || 0) > 0) s.add('plinko');
  if ((u.hiloDrawCount || 0) > 0) s.add('hilo');
  if ((u.bjDrawCount || 0) > 0) s.add('blackjack');
  ['roulette', 'horserace', 'stock'].forEach((k) => { if (gp[k]) s.add(k); });
  return s;
}

// 모든 게임 누적 플레이 판수 (개별 시도 카운터 합산)
function _totalPlays(u) {
  return (u.slotSpinCount || 0)
    + (u.plinkoDropCount || 0)
    + (u.hiloDrawCount || 0)
    + (u.bjDrawCount || 0)
    + (u.clawDrawCount || 0);
}

const _clamp = (v, max) => Math.min(Math.max(0, v | 0), max);

const ACHIEVEMENTS = [
  // ── 초급 ──
  { id: 'firstGame', emoji: '👶', name: '첫 걸음', desc: '아무 게임 1번 참여하기',
    reward: 100, tier: 'beginner', max: 1, cur: (u) => (_playedGames(u).size > 0 ? 1 : 0) },
  { id: 'slotBig', emoji: '💥', name: '운빨왕', desc: '슬롯에서 5배율 이상 1회 달성',
    reward: 250, tier: 'beginner', max: 1, cur: (u) => (u.slotBigWin ? 1 : 0) },
  { id: 'lotteryFan', emoji: '🎟️', name: '올인', desc: '복권 5장 구매하기',
    reward: 150, tier: 'beginner', max: 5, cur: (u) => _clamp(_lotteryTicketCount(u), 5) },
  { id: 'richGuy', emoji: '💰', name: '도박사', desc: '코인 100개 이상 보유하기',
    reward: 200, tier: 'beginner', max: 100, cur: (u) => _clamp(u.coins || 0, 100) },
  { id: 'allGames', emoji: '🍽️', name: '잡식가', desc: '5가지 다른 게임 참여하기',
    reward: 300, tier: 'beginner', max: 5, cur: (u) => _clamp(_playedGames(u).size, 5) },

  // ── 중급 ──
  { id: 'hjStreak', emoji: '🔥', name: '꾼', desc: '홀짝 3연속 맞추기',
    reward: 400, tier: 'intermediate', max: 3, cur: (u) => _clamp(u.hjWinStreak || 0, 3) },
  { id: 'slotGrinder', emoji: '🎰', name: '슬롯 중독', desc: '슬롯 50판 돌리기',
    reward: 300, tier: 'intermediate', max: 50, cur: (u) => _clamp(u.slotSpinCount || 0, 50) },
  { id: 'plinkoFan', emoji: '🔵', name: '플린코 마니아', desc: '플린코 50번 떨어뜨리기',
    reward: 300, tier: 'intermediate', max: 50, cur: (u) => _clamp(u.plinkoDropCount || 0, 50) },
  { id: 'hiloChallenger', emoji: '🃏', name: '하이로우 도전자', desc: '하이로우에서 카드 30번 뒤집기',
    reward: 250, tier: 'intermediate', max: 30, cur: (u) => _clamp(u.hiloDrawCount || 0, 30) },
  { id: 'bjRegular', emoji: '♠️', name: '블랙잭 단골', desc: '블랙잭에서 카드 40장 받기',
    reward: 250, tier: 'intermediate', max: 40, cur: (u) => _clamp(u.bjDrawCount || 0, 40) },
  { id: 'clawArtisan', emoji: '🧸', name: '집게 장인', desc: '인형뽑기 30번 시도',
    reward: 250, tier: 'intermediate', max: 30, cur: (u) => _clamp(u.clawDrawCount || 0, 30) },
  { id: 'rescueRegular', emoji: '🆘', name: '단골 구조대', desc: '구조 5회 받기',
    reward: 200, tier: 'intermediate', max: 5, cur: (u) => _clamp(u.rescueCount || 0, 5) },

  // ── 상급 ──
  { id: 'bigHand', emoji: '💎', name: '큰손', desc: '코인 1,000개 이상 보유하기',
    reward: 500, tier: 'advanced', max: 1000, cur: (u) => _clamp(u.coins || 0, 1000) },
  { id: 'billionaire', emoji: '🏦', name: '억만장자', desc: '코인 5,000개 이상 보유하기',
    reward: 1000, tier: 'advanced', max: 5000, cur: (u) => _clamp(u.coins || 0, 5000) },
  { id: 'veteran', emoji: '🎮', name: '게임 마스터', desc: '여러 게임 누적 200회 플레이',
    reward: 800, tier: 'advanced', max: 200, cur: (u) => _clamp(_totalPlays(u), 200) },
  { id: 'clawMaster', emoji: '🏆', name: '도감 마스터', desc: '인형 도감 3회 완성',
    reward: 600, tier: 'advanced', max: 3, cur: (u) => _clamp((u.clawBingo || {}).fullClears || 0, 3) },
  { id: 'hjStreak5', emoji: '🔥', name: '연승 행진', desc: '홀짝 5연속 맞추기',
    reward: 700, tier: 'advanced', max: 5, cur: (u) => _clamp(u.hjWinStreak || 0, 5) },
  { id: 'hjStreak7', emoji: '⚡', name: '연승의 신', desc: '홀짝 7연속 맞추기',
    reward: 1200, tier: 'advanced', max: 7, cur: (u) => _clamp(u.hjWinStreak || 0, 7) },
  { id: 'lotteryWhale', emoji: '🐳', name: '복권 큰손', desc: '복권 누적 30장 구매',
    reward: 400, tier: 'advanced', max: 30, cur: (u) => _clamp(_lotteryTicketCount(u), 30) },
  { id: 'polymath', emoji: '🎲', name: '만물박사', desc: '10종 게임 모두 플레이',
    reward: 1000, tier: 'advanced', max: 10, cur: (u) => _clamp(_playedGames(u).size, 10) },
];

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

  // 홀짝 연승 카운터 유지 (라운드별 트랜잭션). 달성 판정은 아래 공통 루프가
  // 동기화된 hjWinStreak 값으로 처리하므로 여기선 카운터만 갱신한다.
  await _checkHjStreakAsync(u);

  const fresh = store.users[currentUser] || u;
  const claimed = fresh.achievements || {};
  for (const a of ACHIEVEMENTS) {
    if (claimed[a.id]) continue;
    if (a.cur(fresh) >= a.max) await awardAchievement(a.id);
  }

  if (document.getElementById('page-achievements')?.classList.contains('active')) {
    renderAchievements();
  }
}

// ============================
//  홀짝 스트릭 (비동기 트랜잭션) — hjWinStreak 카운터만 유지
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
    await window._runTransaction(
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
function _achievementCardHtml(ach, u, done) {
  const cur = ach.cur(u);
  const max = ach.max;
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
}

function renderAchievements() {
  const el = document.getElementById('achievements-content');
  if (!el) return;

  const u = store.users[currentUser];
  if (!u) return;

  const claimed = u.achievements || {};
  const claimedCount = ACHIEVEMENTS.filter(a => claimed[a.id]).length;
  const totalReward = ACHIEVEMENTS.filter(a => claimed[a.id]).reduce((s, a) => s + a.reward, 0);

  const tiersHtml = ACH_TIERS.map(tier => {
    const list = ACHIEVEMENTS.filter(a => a.tier === tier.key);
    if (!list.length) return '';
    const doneInTier = list.filter(a => claimed[a.id]).length;
    return `
      <div style="display:flex;align-items:center;gap:0.4rem;margin:1rem 0 0.5rem">
        <div style="font-family:'Jua',sans-serif;font-size:1.05rem">${tier.emoji} ${tier.label}</div>
        <div style="font-size:0.75rem;color:var(--text-muted)">${doneInTier}/${list.length}</div>
      </div>
      ${list.map(a => _achievementCardHtml(a, u, !!claimed[a.id])).join('')}`;
  }).join('');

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
    ${tiersHtml}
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

  const tiersHtml = ACH_TIERS.map(tier => {
    const list = ACHIEVEMENTS.filter(a => a.tier === tier.key);
    if (!list.length) return '';
    return `
      <div style="font-size:0.75rem;color:var(--text-muted);font-weight:800;margin:0.6rem 0 0.35rem">${tier.emoji} ${tier.label}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.4rem">
        ${list.map(a => {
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
      </div>`;
  }).join('');

  el.innerHTML = `
    ${tiersHtml}
    <div style="margin-top:0.5rem;font-size:0.72rem;color:var(--text-muted);text-align:right">
      전체 ${users.length}명 기준
    </div>
  `;
}
