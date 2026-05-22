# 🔒 Firebase Realtime Database Security Rules

이 폴더는 `snack-mini-game` Firebase 프로젝트에 적용할 보안 규칙을 담고 있습니다.

> 명세서 `SNACK_BETTING_V2.md` 섹션 7은 **Firestore Rules** 기준이지만,
> 이 프로젝트는 **Realtime Database**를 사용하므로 RTDB 문법으로 변환한 버전입니다.

---

## 📁 파일

| 파일 | 설명 |
|------|------|
| `database.rules.json` | Realtime DB에 적용할 보안 규칙 (이 파일을 복붙) |

---

## 🚀 적용 방법

### 1. 관리자 UID 등록

이 규칙은 `/admins/{uid}: true` 노드에 등록된 UID를 관리자로 인식합니다.

1. [Firebase Console](https://console.firebase.google.com/project/snack-mini-game/authentication/users) →
   Authentication → Users 탭에서 관리자 계정의 **User UID** 복사
   (이메일 로그인용 계정 — 이 프로젝트에서는 `auth.js`의 `loginOrRegister()` →
   `"관리자"` 닉네임으로 사용하는 그 계정)
2. [Realtime Database](https://console.firebase.google.com/project/snack-mini-game/database) →
   `Data` 탭에서 루트에 다음 노드 수동 추가:

```
admins/
  <ADMIN_UID_HERE>: true
```

여러 관리자가 있다면 여러 줄 추가.

### 2. 규칙 적용

1. [Realtime Database Console](https://console.firebase.google.com/project/snack-mini-game/database) →
   **Rules** 탭으로 이동
2. `database.rules.json`의 내용을 전체 복사
3. 콘솔 편집기에 붙여넣기 후 **게시(Publish)** 클릭
4. 시뮬레이터로 몇 가지 테스트 (선택)

---

## 🛡️ 보안 모델

### 인증

- **일반 유저**: Firebase 익명 로그인 (`signInAnonymously`) → 랜덤 UID
- **관리자**: Firebase 이메일/비밀번호 로그인 → 고정 UID, `admins/{uid}` 등록 필수

### 권한 매트릭스

| 노드 | 읽기 | 쓰기 |
|------|------|------|
| `admins/` | 인증 사용자 | ❌ (콘솔에서 수동) |
| `store/users/` | 인증 사용자 | 인증 사용자 † |
| `store/snacks` | 인증 사용자 | 관리자만 |
| `store/bettingOpen` | 인증 사용자 | 관리자만 |
| `store/gameToggles` | 인증 사용자 | 관리자만 |
| `store/settings` (초대코드) | 인증 사용자 § | 관리자만 |
| `store/holdjak` | 인증 사용자 | 인증 사용자 ‡ |
| `store/slot` (배율) | 인증 사용자 | 관리자만 |
| `store/exchange` | 인증 사용자 | 관리자만 |
| `store/roulette` | 인증 사용자 | 인증 사용자 ‡ |
| `store/horserace` | 인증 사용자 | 인증 사용자 ‡ |
| `store/lottery` | 인증 사용자 | 인증 사용자 ‡ |
| `store/stockMarket` | 인증 사용자 | 관리자만 |
| `store/pvp` | 인증 사용자 | 인증 사용자 |
| `store/jackpot` | 인증 사용자 | 인증 사용자 |
| `notices/` | 인증 사용자 | 관리자만 |
| `raffles/` | 인증 사용자 | 인증 사용자 ‡ |
| `adminLogs/` | 관리자만 | 관리자만 |
| `presence/{uid}` | 인증 사용자 | 본인 또는 관리자 |
| `logs/rescue/` | 관리자만 (읽기) | 인증 사용자 |

> † **users/**: 다른 유저의 코인/볼을 수정할 수 있는 이유는 정산 로직(룰렛/경마/복권/홀짝 당첨 지급, PvP 결산)이 클라이언트에서 트랜잭션으로 실행되기 때문입니다. 부정행위 방지는 **클라이언트 트랜잭션 + `paid`/`wonAmount` 플래그 멱등성**으로 처리합니다. 완전한 차단이 필요하면 Cloud Functions로 정산 로직을 이전해야 합니다.

> § **settings/inviteCode**: 클라이언트에서 평문 비교하므로 인증된 유저는 누구나 코드를 조회 가능합니다. 비기술 트롤 진입 차단용 가벼운 게이트이며, 강한 보안이 필요하면 Cloud Functions로 검증해야 합니다. 자동 스케줄(`settings/bettingSchedule`)도 같은 노드 아래 저장되어 관리자만 쓸 수 있습니다.

> ¶ **자동 스케줄러**: `autoschedule.js`가 `store/horserace/schedule`, `store/lottery/schedule`에 시간대/주기 설정을 저장합니다. 부모 노드(`horserace`/`lottery`)가 인증 사용자 write이므로 일반 유저도 이론상 변경 가능하지만, UI에서는 관리자 페이지에서만 노출됩니다. 강제 차단이 필요하면 해당 sub-key에 별도 `.write` rule을 추가하세요.

> ‡ **자동 게임 라운드 / 추첨**: 룰렛/경마/복권의 `status: spinning|racing|drawn → done` 전환 트랜잭션은 관리자가 아닌 첫 번째 유저 클라이언트가 commit하도록 설계되어 있어 인증 사용자 누구나 쓸 수 있어야 합니다. `raffles/`도 유저가 직접 `entries/$uid`에 자신을 등록(응모)해야 하므로 같은 정책을 사용합니다. 라운드 생성/마감/스핀/추첨 진행은 관리자만 가능하지만 RTDB rules로 키 단위 권한 구분이 까다로워 노드 전체를 인증 사용자에게 허용했습니다. (관리자만 호출하는 admin 액션은 클라이언트 코드 차원에서 제한됨)

### 명세 차이점

명세서 섹션 7의 Firestore Rules 대비 차이점:

1. **bets/{uid}** 분리 없음 — RTDB는 nested document가 없어 `users/{uid}/<game>Bets/`로 통합
2. **isAdmin 헬퍼 함수** — RTDB rules는 함수 정의 불가, 매번 inline으로 `root.child('admins').child(auth.uid).val() === true` 사용
3. **stockMarket** — Firestore의 `get()` 대신 RTDB의 `.read`/`.write` 권한만 사용

---

## 🧪 검증 방법

규칙 적용 후 다음 시나리오를 시뮬레이터(Firebase Console → Rules → Simulator)로 테스트:

| 시나리오 | 예상 결과 |
|---------|----------|
| 비인증 사용자가 `/store/users` 읽기 | ❌ 거부 |
| 익명 유저가 `/store/snacks` 쓰기 | ❌ 거부 |
| 관리자가 `/store/snacks` 쓰기 | ✅ 허용 |
| 익명 유저가 `/notices` 읽기 | ✅ 허용 |
| 익명 유저가 `/notices` 쓰기 | ❌ 거부 |
| 관리자가 `/adminLogs` 읽기 | ✅ 허용 |
| 익명 유저가 `/adminLogs` 읽기 | ❌ 거부 |
| 익명 유저가 본인 `/presence/{uid}` 쓰기 | ✅ 허용 |
| 익명 유저가 다른 사람 `/presence/{uid}` 쓰기 | ❌ 거부 |

---

## ⚠️ 적용 전 체크리스트

- [ ] Firebase Console에서 관리자 UID를 `/admins/{uid}: true`로 등록했는가?
- [ ] 관리자 계정이 이메일/비밀번호 로그인으로 정상 작동하는가?
- [ ] 익명 로그인(`signInAnonymously`)이 활성화되어 있는가?
- [ ] 기존 데이터 백업을 받았는가? (`Data → ⋮ → Export JSON`)

규칙 적용 직후 1~2분간 익명 유저로 베팅·게임 진행 → 관리자 로그인 → 라운드 시작 등을
시연해서 정상 동작 확인 권장.
