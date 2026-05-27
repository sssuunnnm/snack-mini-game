# 🍿 간식 베팅 v2 — 확장판 개발 명세서

## 프로젝트 개요

기존 `index.html` 기반 간식 베팅 게임의 확장판.  
Firebase Firestore + Realtime DB 기반, 순수 HTML/CSS/JS (모듈 분리).

---

## 파일 구조

```
/
├── index.html
├── style.css
├── firebase.js          # Firebase 초기화
├── store.js             # 전역 상태
├── ui.js                # 페이지/탭 전환, 토스트
├── auth.js              # 로그인/회원가입
├── fortune.js           # 운세 카드
├── betting.js           # 간식 베팅 (수동)
├── holdjak.js           # 홀짝 (수동)
├── slot.js              # 슬롯머신 (수동)
├── pvp.js               # PvP 가위바위보 (수동)
├── exchange.js          # 환전소
├── rescue.js            # 구조센터
├── admin.js             # 관리자 기능 (기존)
│
│── [신규] roulette.js   # 룰렛 (자동)
│── [신규] horserace.js  # 경마 (자동)
│── [신규] lottery.js    # 복권 자동 추첨
│── [신규] stockgame.js  # 주식/코인 시세 변동
└── [신규] admin_v2.js   # 관리자 대시보드 v2
```

---

## 1. 게임 분류 체계

### 수동 진행 (기존 유지)
유저 또는 관리자가 직접 트리거해야 결과 발생.

| 게임 | 트리거 |
|------|--------|
| 간식 베팅 | 관리자가 결과 입력 |
| 홀짝 | 50초 카운트다운 후 50:50 무작위 (관리자 조작 불가) |
| 슬롯머신 | 유저가 버튼 클릭 |
| PvP 가위바위보 | 관리자 승인 후 양측 선택 |

### 자동 진행 (신규)
Firebase 타이머 or 클라이언트 인터벌로 자동 실행. 운영 시간은 **전역 운영 시간**(`settings.operatingHours`)으로 한 번에 관리하고, 게임별로는 참여 여부와 라운드 주기만 설정한다.

| 게임 | 주기 | 설명 |
|------|------|------|
| 룰렛 | 관리자 설정 | 베팅 마감 후 자동 스핀, 결과 Firestore 저장 |
| 경마 | 전역 운영시간 + 게임별 주기 | 말 선택 베팅 → 자동 레이스 애니메이션 → 결과 |
| 복권 | 전역 운영시간 + 게임별 주기 | 번호 자동 추첨, 일치 개수별 배당 |
| 주식/코인 | 30초~5분 | 시세 자동 변동, 유저는 매수/매도로 코인 획득 |

---

## 2. Firestore 데이터 구조

### 기존 컬렉션 (유지)
```
users/{uid}
  - nick, coins, balls, isAdmin, createdAt

bets/{snackId}/betters/{uid}
  - amount, placedAt

gameSettings (doc)
  - bettingOpen, slotPayouts, exchangeRate, ...
```

### 신규 컬렉션

```
gameToggles (doc)
  - roulette: true/false
  - horserace: true/false
  - lottery: true/false
  - stock: true/false
  - [기존 게임들도 포함]

rouletteRounds/{roundId}
  - status: "open" | "spinning" | "done"
  - result: number (0~36)
  - bets/{uid}: { type, amount }   # type: "red"|"black"|"number"|"odd"|"even"
  - createdAt, closedAt, resolvedAt

horseraceRounds/{roundId}
  - status: "open" | "racing" | "done"
  - horses: [{id, name, odds}]     # 3~6마리
  - winner: horseId
  - bets/{uid}: { horseId, amount }
  - createdAt, closedAt, resolvedAt

lotteryRounds/{roundId}
  - status: "open" | "drawn" | "done"
  - numbers: [n1,n2,n3,n4,n5,n6]  # 추첨 결과
  - payouts: {6: 500, 5: 50, 4: 10, 3: 3}  # 배율
  - tickets/{uid}: { picks: [n1..n6], amount }
  - createdAt, drawnAt

stockMarket (doc)
  - assets: [{id, name, emoji, price, prevPrice}]
  - lastUpdated

stockPositions/{uid}/{assetId}
  - qty, avgPrice

adminLogs/{logId}
  - adminUid, adminNick, action, detail, timestamp

notices/{noticeId}
  - title, body, createdAt, createdBy
  - isActive: true/false
```

---

## 3. 신규 게임 상세 스펙

### 3-1. 룰렛 (`roulette.js`)

**UI 탭:** `🎡 룰렛` (하단 네비에 추가)

**베팅 옵션:**
- 빨강/검정 (1:1)
- 홀수/짝수 (1:1)
- 숫자 직접 (35:1)
- 1~18 / 19~36 (1:1)

**흐름:**
1. 관리자가 라운드 생성 → status: "open"
2. 유저들 베팅 (마감 전까지 변경 가능)
3. 관리자가 마감 → status: "spinning"
4. 클라이언트에서 룰렛 휠 CSS 애니메이션 자동 재생 (3~5초)
5. Firestore에서 result 읽어 배당 자동 지급
6. status: "done", 결과 오버레이 표시

**룰렛 휠:** CSS `transform: rotate()` 애니메이션, 37칸 (0~36), 빨/검 색상 표시

---

### 3-2. 경마 (`horserace.js`)

**UI 탭:** `🐎 경마` (하단 네비에 추가)

**흐름:**
1. 관리자가 라운드 생성 시 말 3~6마리 설정 (이름, 배당률)
2. 유저들 말 선택 + 코인 베팅
3. 관리자 마감 → 레이스 시작
4. 클라이언트 애니메이션: 말들이 트랙을 달리는 프로그레스바 형태
   - 각 말의 속도는 랜덤(seed는 roundId 기반)
   - 결과는 Firestore의 winner 필드 기준 (클라이언트 애니메이션과 동기화)
5. 승자 말에 베팅한 유저에게 `베팅액 × 배당률` 지급

**애니메이션:** CSS 트랜지션 기반 수평 프로그레스바, 말 이모지(🐎) 이동

---

### 3-3. 복권 (`lottery.js`)

**UI 탭:** `🎟️ 복권` (하단 네비에 추가)

**흐름:**
1. 관리자가 라운드 오픈 (구매 기간 설정)
2. 유저: 1~45 중 6개 선택 or 자동 선택, 코인 소모
3. 관리자 마감 → 자동 추첨 (JS `Math.random()` 6개 번호)
4. 결과 저장 후 각 유저 티켓과 대조하여 배당 자동 지급
5. 결과 화면: 번호 공 애니메이션 (순차 등장)

**배당표 (기본값, 관리자 변경 가능):**
| 일치 | 배율 |
|------|------|
| 6개 | ×500 |
| 5개 | ×50 |
| 4개 | ×10 |
| 3개 | ×3 |

---

### 3-4. 주식/코인 시장 (`stockgame.js`)

**UI 탭:** `📈 주식` (하단 네비에 추가)

**흐름:**
- Firestore `stockMarket` doc을 관리자(또는 자동 클라우드 함수)가 주기적으로 업데이트
- 클라이언트는 `onSnapshot`으로 실시간 시세 수신
- 유저: 매수(코인 소모 → 주식 취득) / 매도(주식 반환 → 코인 획득)
- 시세 변동폭: ±5~20% 랜덤 (관리자 설정 가능)
- 차트: 최근 10개 시세 스파크라인 (Canvas 또는 SVG)

**보유 자산:** `stockPositions/{uid}/{assetId}` 에 수량/평균단가 저장

---

## 4. 관리자 대시보드 v2 (`admin_v2.js`)

### 접근
- 기존과 동일: `isAdmin === true` 유저만 접근
- 별도 페이지 `page-admin` 추가 (하단 네비 맨 우측 ⚙️ 아이콘)

### 섹션 구성

#### 4-1. 게임 ON/OFF 토글
```
[ 간식베팅 🟢 ] [ 홀짝 🟢 ] [ 슬롯 🟢 ]
[ PvP 🟢 ]      [ 룰렛 🔴 ] [ 경마 🟢 ]
[ 복권 🟢 ]     [ 주식 🟢 ]
```
- Firestore `gameToggles` doc 실시간 업데이트
- 토글 OFF 시 해당 탭에서 유저에게 "현재 운영 중단" 메시지 표시

#### 4-2. 유저 관리
- 유저 목록 테이블 (닉네임, 코인, 볼, 가입일)
- 각 유저 행에 [코인 조정] [볼 조정] 버튼
  - 클릭 시 인풋 팝업 → 양수/음수 입력 → Firestore 업데이트
  - adminLogs에 자동 기록

#### 4-3. 게임 라운드 관리
각 자동 게임별 서브탭:
- **룰렛:** 새 라운드 생성 / 현재 라운드 마감 / 결과 확인
- **경마:** 말 이름·배당 설정 / 라운드 생성·마감 / 우승마 지정
- **복권:** 라운드 오픈 / 추첨 실행 / 당첨자 목록
- **주식:** 종목 추가/제거 / 시세 수동 조정 / 변동폭 설정

#### 4-4. 이벤트/공지 발송
- 제목 + 본문 입력
- [전체 발송] 클릭 → `notices` 컬렉션에 저장
- 유저 화면 상단에 공지 배너 자동 표시 (`onSnapshot`)
- 공지 비활성화 버튼

#### 4-5. 실시간 로그
- `adminLogs` 컬렉션 최신 50건 실시간 표시
- 컬럼: 시각 / 관리자 / 액션 / 상세
- 필터: 액션 타입별 (코인조정 / 게임진행 / 공지 / 기타)

---

## 5. 하단 네비게이션 업데이트

기존 8개 → 최대 12개 (스크롤 가능한 수평 스크롤로 변경)

```
🎯베팅 | 🆘구조 | 🎲홀짝 | 🎰슬롯 | ✊PvP | 💱환전소 | 🎡룰렛 | 🐎경마 | 🎟️복권 | 📈주식 | 🏆리더보드 | 📊현황판
```

관리자 전용: 우측 상단 고정 ⚙️ 버튼으로 어드민 페이지 진입

---

## 6. 공통 규칙

### 코인 vs 볼
- **코인(🪙):** 슬롯, PvP, 룰렛, 경마, 복권, 주식에 사용
- **볼(🎳):** 간식 베팅 전용
- 환전소에서 코인 → 볼 변환 (기존 유지)

### 베팅 유효성 검사
- 잔액 초과 베팅 불가 (클라이언트 + Firestore 트랜잭션)
- 마감된 라운드에 베팅 불가 (status 체크)
- 게임 OFF 상태에서 베팅 불가 (gameToggles 체크)

### 보안
- 코인 증감은 반드시 Firestore 트랜잭션 사용
- 관리자 액션은 `isAdmin` 서버사이드 체크 (Firestore Rules)
- 모든 관리자 액션은 `adminLogs`에 기록

### 에러 처리
- 네트워크 오류 시 토스트 메시지 표시
- 낙관적 업데이트 후 실패 시 롤백

---

## 7. Firestore Security Rules (추가분)

```javascript
// gameToggles - 읽기 모두, 쓰기 관리자만
match /gameToggles/{doc} {
  allow read: if request.auth != null;
  allow write: if isAdmin();
}

// rouletteRounds - 베팅은 본인만, 라운드 생성/마감은 관리자
match /rouletteRounds/{roundId} {
  allow read: if request.auth != null;
  allow create, update: if isAdmin();

  match /bets/{uid} {
    allow read: if request.auth != null;
    allow write: if request.auth.uid == uid;
  }
}

// horseraceRounds, lotteryRounds - 동일 패턴
// stockMarket - 읽기 모두, 쓰기 관리자만
// adminLogs - 읽기/쓰기 관리자만
// notices - 읽기 모두, 쓰기 관리자만

function isAdmin() {
  return get(/databases/$(database)/documents/users/$(request.auth.uid)).data.isAdmin == true;
}
```

---

## 8. 개발 우선순위

| 순서 | 작업 | 파일 |
|------|------|------|
| 1 | 하단 네비 스크롤 개선 | `style.css`, `index.html` |
| 2 | 게임 ON/OFF 토글 시스템 | `admin_v2.js`, `store.js` |
| 3 | 관리자 대시보드 v2 기본 틀 | `admin_v2.js`, `index.html` |
| 4 | 유저 코인/볼 직접 조정 | `admin_v2.js` |
| 5 | 공지 시스템 | `admin_v2.js`, `ui.js` |
| 6 | 실시간 로그 | `admin_v2.js` |
| 7 | 룰렛 | `roulette.js` |
| 8 | 경마 | `horserace.js` |
| 9 | 복권 | `lottery.js` |
| 10 | 주식/코인 시장 | `stockgame.js` |
| 11 | Firestore Rules 업데이트 | `firestore.rules` |

---

## 9. Claude Code 작업 지시 방법

각 순서별로 아래 형식으로 지시:

```
[작업 N] {작업명}

대상 파일: xxx.js, yyy.html
참고 파일: zzz.js (기존 패턴 참고)
Firestore 컬렉션: 위 명세서 섹션 2 참고

요구사항:
1. ...
2. ...

완료 조건:
- ...
```

---

## 10. 가입 보안 — 공용 초대코드

### 구조
- Firestore `gameSettings` doc에 `inviteCode: "xxxx"` 필드 추가
- 가입 시 코드 입력 필드 추가, 불일치 시 가입 차단
- 관리자 대시보드에서 코드 변경 가능

### auth.js 수정
새 계정 생성(③ 단계) 직전에 코드 검증 추가:

```js
const savedCode = store.settings?.inviteCode;
if (savedCode && inviteInput !== savedCode) {
  toast("초대코드가 올바르지 않아요", "error");
  return;
}
```

### 운영 방법
- 초기 코드 단톡 공유
- 트롤 의심 시 코드 변경 → 기존 유저 영향 없음 (이미 가입 완료)

---

## 부록 — 구현 결과와 명세 차이점

명세 작성 후 실제 구현/운영하며 생긴 차이를 정리합니다. 진행 이력은 [`CHANGELOG.md`](./CHANGELOG.md) 참고.

### 데이터베이스
- **Firestore → Realtime Database**: 본 명세는 Firestore 기준이지만 실제 구현은 RTDB 사용. 권한 규칙은 [`security-rules/database.rules.json`](./security-rules/database.rules.json)로 변환됨.
- `bets/{uid}` 분리 없이 `users/{uid}/<game>Bets/`로 통합.

### 정산 / 라운드 전환
- `status → done` 전환 트랜잭션은 관리자가 아닌 **첫 클라이언트**가 commit하고 정산도 수행. 중복 지급은 `paid` / `wonAmount` 플래그 멱등성으로 차단.

### 자동 스케줄러 (`autoschedule.js`, 명세 외)
- **전역 운영 시간**: 모든 자동 게임(경마·복권·홀짝·베팅)이 `store/settings/operatingHours = {enabled, startHour, startMin, endHour, endMin}` 단일 윈도우를 공유. 시작/마감(끝 < 시작이면 자정 넘김)을 관리자 페이지 한 곳에서 관리.
- 게임별 설정은 **참여 여부 + 라운드 주기**만 보유:
  - 경마/복권: `store/{game}/schedule = {enabled, intervalMin}` — 운영 시간 안에서 `intervalMin`분마다 라운드 오픈·마감.
  - 홀짝: `store/holdjak/schedule = {enabled}` — 라운드 길이는 `HJ_DURATION`(초).
  - 베팅: `store/settings/bettingSchedule = {enabled}` — 윈도우는 `operatingHours` 사용, 새 윈도우 시작 시 이전 라운드 베팅 자동 환불.
- 자동 운영 조건은 **전역 `operatingHours.enabled`(마스터) + 게임별 `schedule.enabled`(참여)** 둘 다 ON. 둘 중 하나라도 OFF면 해당 게임은 자동 진행하지 않음.
- 현황판 리더보드 상단에 운영 상태 배너 표시 — 운영 중이면 "종료까지", 대기 중이면 "다음 운영까지" `HH:MM:SS` 1초 카운트다운.
- 룰렛은 라운드 단위 admin 스핀 대신 **per-user 스핀(50코인 수수료)** 모델로 전환.
- 홀짝은 결과 공개 후 자동으로 다음 라운드 진입.

### 인증
- 익명 UID를 새로고침 간 보존 (localStorage 기반), 초기화 완료 전 로그인 시도 시 대기 처리.

### 관리자 / UX
- 메인 관리자 페이지에 간식별 베팅 내역 breakdown 표시.
- 베팅 입력은 +/- 버튼 외에 직접 숫자 입력도 허용.
- 운세 추첨 애니메이션 시간 연장.
