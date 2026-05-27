# 🍿 간식 베팅 v2

Firebase Realtime Database 기반의 멀티플레이어 미니게임 모음 — 코인을 벌어 간식 베팅에 쓰자.

순수 HTML / CSS / JS (모듈 분리, 빌드 없음). 모든 상태는 Firebase RTDB에서 실시간 동기화.

---

## 🎮 게임 목록

### 🎯 수동 게임 (관리자/유저가 직접 트리거)
| 게임 | 통화 | 핵심 |
|------|------|------|
| 🎯 간식 베팅 | 🎳 볼 | 관리자가 결과 입력, 가장 많이 베팅한 간식이 분배 |
| 🎲 홀짝 | 🪙 코인 | 50초 카운트다운, 결과는 항상 50:50 무작위 (관리자 조작 불가) |
| 🎰 슬롯 | 🪙 코인 | 6심볼, 가중치/배율 관리자 조정 가능 |
| 🃏 하이로우 | 🪙 코인 | 다음 카드 높음/낮음 예측, 연속 적중 시 배당 누적, 무승부 재예측, 언제든 캐시아웃 |
| ♠️ 블랙잭 | 🪙 코인 | 21 근접 승부, 히트/스탠드/더블, 블랙잭 3:2, 딜러 S17 (미니멀: 스플릿·인슈어런스 없음) |
| 🧸 인형뽑기 | 🪙 코인 | 3×3 도감 빙고, 조준해 인형 수집, 5연속 실패 시 확정(천장), 라인 완성+풀하우스 보너스 |
| 🔵 플린코 | 🪙 코인 | 공을 떨어뜨려 핀에 튕기며 하강, 바닥 9슬롯 안착 배율로 정산, 가운데=저배율·양끝=대박 |
| 🏆 토너먼트 | 🪙 코인 | 참가비→상금풀 싱글 엘리미네이션 가위바위보, 우승자(±준우승) 분배 |

### 🤖 자동 게임 (라운드 단위 동기화 애니메이션)
| 게임 | 통화 | 핵심 |
|------|------|------|
| 🎡 룰렛 | 🪙 코인 | 6옵션 + 숫자 직접, conic-gradient 휠 |
| 🐎 경마 | 🪙 코인 | 3~6마리 가변, hash 기반 트랙 동기화 |
| 🎟️ 복권 | 🪙 코인 | 6/45, 1초 간격 공 순차 등장 |
| 📈 주식 | 🪙 코인 | SVG 스파크라인, 30초 자동 틱, 3틱 연속 최저가 시 상장폐지(50% 환불) |

### 💰 보조 시스템
- 💱 **환전소**: 코인 → 볼 (단계별 환율 상승)
- 🆘 **구조 센터**: 코인 < 10 시 30분마다 1~100코인, 일생 1회 ×2/×5 보너스
- 🔮 **운세 카드**: 첫 로그인 시 1~80코인 분배 (등급별 가중치)
- 📢 **공지 시스템**: 관리자 → 모든 유저 상단 fixed 배너
- 🏆 **리더보드 / 📊 현황판**: 실시간 순위 + 온라인 presence + 운영 시간 카운트다운 배너
- 🔑 **초대코드 가입**: 신규 가입 시 관리자가 설정한 초대코드 검증
- 🕒 **전역 운영 시간**: 모든 자동 게임(경마·복권·홀짝·베팅)이 공유하는 단일 운영 시간대 — 시작/마감을 한 곳에서 관리, 게임별로는 참여 여부와 라운드 주기만 설정
- ⏱️ **자동 스케줄러**: 전역 운영 시간 안에서 게임별 주기마다 라운드 자동 오픈·마감
- 🎁 **추첨 (raffle)**: 관리자가 상품/참가비/당첨자 수 설정 → 유저 응모 → 랜덤 추첨

---

## 📁 파일 구조

```
/
├── index.html            # 모든 페이지 마크업 (SPA 형태로 .page 전환)
├── style.css             # 전체 스타일 (게임별 섹션 분리)
├── firebase.js           # Firebase 초기화 (RTDB + Auth)
│
├── store.js              # 전역 상태 + onValue 동기화 + presence
├── ui.js                 # 페이지 전환, 토스트, 공지 배너, HTML 이스케이프
├── auth.js               # 익명/이메일 로그인, 닉네임 기반 마이그레이션
│
├── fortune.js            # 운세 카드 (가입 직후)
├── betting.js            # 🎯 간식 베팅 + 리더보드/현황판
├── holdjak.js            # 🎲 홀짝
├── slot.js               # 🎰 슬롯 + 잭팟 배너
├── hilo.js               # 🃏 하이로우 (개인 스트릭 카드 게임)
├── blackjack.js          # ♠️ 블랙잭 (21, 미니멀: 히트/스탠드/더블)
├── claw.js               # 🧸 인형뽑기 (3×3 빙고 수집 + 천장)
├── plinko.js             # 🔵 플린코 (공 낙하 → 9슬롯 배율)
├── tournament.js         # 🏆 토너먼트 (싱글 엘리미네이션 가위바위보)
├── roulette.js           # 🎡 룰렛
├── horserace.js          # 🐎 경마
├── lottery.js            # 🎟️ 복권
├── stockgame.js          # 📈 주식
├── raffle.js             # 🎁 추첨 (당첨자 뽑기)
├── exchange.js           # 💱 환전소
├── rescue.js             # 🆘 구조 센터
│
├── admin.js              # 관리자: 간식/유저/홀짝/슬롯/환전/토너먼트 패널
├── admin_v2.js           # 관리자 v2: 게임 토글/공지/관리자 로그/유저 ± 조정/초대코드
├── autoschedule.js       # 전역 운영시간 + 경마·복권·홀짝·베팅 자동 실행 스케줄러
│
├── SNACK_BETTING_V2.md   # v2 확장 명세서
├── CHANGELOG.md          # v2 작업 1~11번 진행 상황
├── README.md             # 이 파일
│
└── security-rules/
    ├── database.rules.json   # Firebase 콘솔에 복붙할 RTDB 보안 규칙
    └── README.md             # 적용 가이드 + 권한 매트릭스
```

---

## 🗄️ 데이터 모델 (Firebase RTDB)

```
store/
  bettingOpen: bool                 # 간식 베팅 수락 여부
  snacks: [{ id, name, emoji, count }]
  surveyQuestions: [...]            # (legacy)
  users/{uid}: {
    nick, pw, coins, balls, surveyed,
    bets: { [snackId]: amount },           # 간식 베팅
    hjBets: { [round]: {choice, amount} }, # 홀짝
    rouletteBets: { [round]: [...] },      # 룰렛 (다중 베팅)
    horseraceBets: { [round]: {...} },     # 경마
    lotteryTickets: { [round]: [...] },    # 복권 (다중 티켓)
    stockPositions: { [assetId]: {qty, avgPrice} },
    hilo: { active, bet, multiplier, current, suit, streak, lastOutcome }, # 하이로우 진행 상태
    blackjack: { active, phase, bet, doubled, player[], dealer[], lastOutcome, lastPayout }, # 블랙잭 진행 상태
    clawBingo: { board[9], missStreak, claimedLines[8], fullClears, lastResult }, # 인형뽑기 빙고 보드
    fortuneCard, lastRescue, ...
  }
  gameToggles: { snack, holdjak, slot, hilo, blackjack, claw, plinko, tournament, roulette, horserace, lottery, stock }
  plinko: { payouts: [9개 배율] }  # 관리자 조정 가능, 기본 [10,3,1.4,0.6,0.4,0.6,1.4,3,10]
  settings: {
    inviteCode,
    operatingHours: { enabled, startHour, startMin, endHour, endMin },  # 전역 운영 시간 (모든 자동 게임 공유)
    bettingSchedule: { enabled }                                        # 베팅 참여 토글 (윈도우는 operatingHours 사용)
  }
  holdjak: { round, open, result, openedAt, resolvedAt, multiplier, history, schedule: {enabled} }  # 결과 항상 50:50 무작위, 운영 시간은 settings.operatingHours
  slot: { payouts, probabilities }
  exchange: { startedAt, intervalMin, rates }
  tournament: { status, entryCost, prizePool, runnerUpPct, participants, matches, championUid, runnerUpUid }
  roulette: { round, status, result, history }
  horserace: { round, status, horses, winner, history, schedule: {enabled, intervalMin} }  # 운영 시간은 settings.operatingHours
  lottery: { round, status, numbers, payouts, ticketPrice, history, schedule: {enabled, intervalMin} }
  stockMarket: { assets, lastUpdated, volatility, delistings }  # assets[].lowStreak, delistings: 상장폐지 로그
  jackpot: { nick, coins, ts }

notices/{noticeId}: { title, body, createdAt, createdBy, isActive }
raffles/{raffleId}: { title, prize, entryCost, maxWinners, status, entries: {uid: {nick,ts}}, winners: [...] }
adminLogs/{logId}: { action, detail, ts, admin }
presence/{uid}: { nick, lastActive }
logs/rescue/{ts}: { uid, nick, reward, mult, ts }
admins/{uid}: true              # 관리자 화이트리스트 (콘솔에서 수동)
```

---

## 🚀 실행 / 배포

### 로컬 실행
정적 파일이라 어떤 HTTP 서버든 OK.

```bash
python3 -m http.server 8000
# 또는
npx serve .
```

> ⚠️ `file://`로 직접 열면 ES module(`firebase.js`)이 차단됩니다.

### Firebase 설정
`firebase.js`의 `firebaseConfig`는 이미 `snack-mini-game` 프로젝트에 연결되어 있습니다.

본인 프로젝트로 옮기려면:
1. [Firebase Console](https://console.firebase.google.com/)에서 새 프로젝트 + Realtime Database 생성
2. Authentication → 익명 로그인 + 이메일/비밀번호 활성화
3. `firebase.js`의 `firebaseConfig` 객체 교체
4. `security-rules/README.md` 따라 보안 규칙 적용
5. 관리자 계정 생성 + `/admins/{uid}: true` 등록

### 관리자 로그인
- 닉네임: `관리자`
- 이메일 + 비밀번호 (Firebase Auth)

일반 유저는 닉네임 + 4자리 숫자 비밀번호로 익명 가입.

---

## 🛡️ 보안 모델

핵심은 `security-rules/database.rules.json`에 정리되어 있습니다.

- **관리자 식별**: `/admins/{uid}: true` 노드 (콘솔에서 수동 등록)
- **코인/볼 무결성**: 모든 변경은 클라이언트 `runTransaction` (Firebase RTDB transaction)
- **멱등 정산**: 자동 게임은 `paid` 플래그 + 트랜잭션으로 중복 지급 차단
- **감사 추적**: 관리자 액션은 `adminLogs/`에 자동 기록, 페이지에서 필터링 조회

자세한 권한 매트릭스는 [`security-rules/README.md`](./security-rules/README.md) 참고.

---

## 📜 변경 이력

v2 확장 작업의 단계별 진행 상황은 [`CHANGELOG.md`](./CHANGELOG.md)에 정리되어 있습니다.

v2 명세서 원본: [`SNACK_BETTING_V2.md`](./SNACK_BETTING_V2.md)
