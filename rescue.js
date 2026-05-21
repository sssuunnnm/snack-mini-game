// ============================
//  RESCUE SYSTEM
// ============================
const RESCUE_COOLDOWN = 1_800_000; // 30분 = 1,800,000ms

let _rescueCooldownTimer = null;

// FNV-32 hash → [0, 1)  (slot.js 와 동일, 독립 복사)
function _rescueHash(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h / 4294967295;
}

function formatRescueCooldown(ms) {
  if (ms <= 0) return "0초";
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}분 ${String(s).padStart(2, "0")}초` : `${s}초`;
}

function startRescueCooldownTimer(remaining) {
  if (_rescueCooldownTimer) {
    clearInterval(_rescueCooldownTimer);
    _rescueCooldownTimer = null;
  }
  if (remaining <= 0) return;

  const endAt = Date.now() + remaining;
  _rescueCooldownTimer = setInterval(() => {
    const el = document.getElementById("rescue-countdown");
    if (!el) {
      clearInterval(_rescueCooldownTimer);
      _rescueCooldownTimer = null;
      return;
    }
    const left = Math.max(0, endAt - Date.now());
    el.textContent = formatRescueCooldown(left);
    if (left <= 0) {
      clearInterval(_rescueCooldownTimer);
      _rescueCooldownTimer = null;
      renderRescue(); // 쿨다운 종료 → 즉시 재렌더
    }
  }, 1000);
}

function renderRescue() {
  const el = document.getElementById("rescue-content");
  if (!el) return;

  const u = store.users[currentUser];
  if (!u) {
    el.innerHTML = "";
    return;
  }

  const now = Date.now();
  const lastRescue = u.lastRescue || 0;
  const elapsed = lastRescue > 0 ? now - lastRescue : RESCUE_COOLDOWN;
  const onCooldown = lastRescue > 0 && elapsed < RESCUE_COOLDOWN;
  const remaining = onCooldown ? RESCUE_COOLDOWN - elapsed : 0;
  const coins = u.coins || 0;
  const hasLowCoins = coins < 10;
  const eligible = hasLowCoins && !onCooldown;
  const bonusAvailable = !u.rescueBonusUsed;
  const rescueCount = u.rescueCount || 0;

  let stateHtml;
  if (eligible) {
    stateHtml = `
      <button class="btn btn-primary" onclick="claimRescue()" id="rescue-claim-btn">
        🆘 구조 요청하기
      </button>`;
  } else if (!hasLowCoins) {
    stateHtml = `
      <div style="text-align:center;padding:0.6rem;font-size:0.82rem;
        color:var(--text-muted);background:var(--surface2);border-radius:8px">
        코인이 10개 이상이면 구조를 받을 수 없어요 (현재 🪙 ${coins})
      </div>`;
  } else {
    // 쿨다운 중
    stateHtml = `
      <div style="text-align:center;padding:0.5rem 0">
        <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.3rem">
          다음 구조 가능까지
        </div>
        <div id="rescue-countdown"
          style="font-family:'Jua',sans-serif;font-size:1.6rem;color:var(--accent)">
          ${formatRescueCooldown(remaining)}
        </div>
      </div>`;
  }

  el.innerHTML = `
    <div class="card-title">🆘 긴급 구조</div>
    <div style="font-size:0.8rem;color:var(--text-muted);line-height:1.65;margin-bottom:0.75rem">
      코인이 10개 미만일 때 30분마다 1~100코인을 받을 수 있습니다.
    </div>

    <div style="display:flex;gap:0.5rem;margin-bottom:0.75rem">
      <div style="flex:1;text-align:center;padding:0.5rem;border-radius:8px;
        background:var(--surface2);border:1px solid var(--border)">
        <div style="font-size:0.68rem;color:var(--text-muted);margin-bottom:0.15rem">구조 횟수</div>
        <div style="font-family:'Jua',sans-serif;font-size:1.2rem;color:var(--accent2)">${rescueCount}</div>
      </div>
      <div style="flex:1;text-align:center;padding:0.5rem;border-radius:8px;
        background:${bonusAvailable ? "rgba(255,209,102,0.1)" : "var(--surface2)"};
        border:1px solid ${bonusAvailable ? "rgba(255,209,102,0.3)" : "var(--border)"}">
        <div style="font-size:0.68rem;color:var(--text-muted);margin-bottom:0.15rem">보너스</div>
        <div style="font-size:0.82rem;font-weight:800;
          color:${bonusAvailable ? "var(--coin)" : "var(--text-muted)"}">
          ${bonusAvailable ? "✨ 사용 가능" : "사용 완료"}
        </div>
      </div>
    </div>

    ${bonusAvailable ? `
    <div style="font-size:0.72rem;line-height:1.6;padding:0.4rem 0.6rem;
      background:rgba(255,209,102,0.07);border:1px solid rgba(255,209,102,0.2);
      border-radius:8px;margin-bottom:0.75rem;color:var(--text-muted)">
      ✨ <b style="color:var(--coin)">일생 1회 보너스</b> 남아있어요!<br>
      1% 확률 <b>×5배</b> &nbsp;·&nbsp; 10% 확률 <b>×2배</b>
    </div>` : ""}

    ${stateHtml}`;

  startRescueCooldownTimer(remaining);
}

async function claimRescue() {
  const btn = document.getElementById("rescue-claim-btn");
  if (btn) btn.disabled = true;

  try {
    const userRef = dbRef("store/users/" + currentUser);

    const txResult = await window._runTransaction(userRef, (userData) => {
      if (!userData) return; // 사용자 없음 → abort

      const now = Date.now();
      const coins = userData.coins || 0;
      const lastRescue = userData.lastRescue || 0;

      // 자격 검사 (서버 측)
      if (coins >= 10) return; // 코인 충분 → abort
      if (lastRescue > 0 && now - lastRescue < RESCUE_COOLDOWN) return; // 쿨다운 → abort

      const count = (userData.rescueCount || 0) + 1;

      // 기본 보상: 1~100 코인 (서버 검증된 엔트로피)
      const seed = `${currentUser}:rescue:${count}`;
      const baseReward =
        Math.floor(_rescueHash(seed + ":base") * 100) + 1; // 1–100

      // 보너스 (일생 1회)
      let mult = 1;
      let bonusUsed = userData.rescueBonusUsed || false;
      if (!bonusUsed) {
        const rng = _rescueHash(seed + ":bonus");
        if (rng < 0.01) {
          mult = 5;
          bonusUsed = true;
        } else if (rng < 0.11) {
          mult = 2;
          bonusUsed = true;
        }
      }

      const reward = baseReward * mult;

      userData.coins = coins + reward;
      userData.lastRescue = now;
      userData.rescueCount = count;
      userData.rescueBonusUsed = bonusUsed;
      userData.lastRescueReward = reward;
      userData.lastRescueMult = mult;

      return userData; // commit
    });

    if (!txResult.committed) {
      // 거래 중단 사유 판단
      const u = store.users[currentUser];
      const now = Date.now();
      if ((u?.coins || 0) >= 10) {
        toast("코인이 10개 이상이면 구조를 받을 수 없어요", "error");
      } else {
        toast("아직 쿨다운 중이에요", "error");
      }
      renderRescue();
      return;
    }

    const snap = txResult.snapshot.val();
    const reward = snap.lastRescueReward;
    const mult = snap.lastRescueMult;

    // 로그 기록
    window._set(dbRef(`logs/rescue/${Date.now()}`), {
      uid: currentUser,
      nick: currentNick,
      reward,
      mult,
      ts: Date.now(),
    }).catch(() => {});

    if (mult > 1) {
      const baseReward = Math.round(reward / mult);
      toast(
        `🎉 보너스 발동! ${baseReward} × ${mult} = +${reward}코인!`,
        "success",
      );
    } else {
      toast(`🆘 구조 완료! +${reward}코인 지급되었어요`, "success");
    }
  } catch (err) {
    toast(err.message || "구조 요청 실패", "error");
    renderRescue();
  }
}
