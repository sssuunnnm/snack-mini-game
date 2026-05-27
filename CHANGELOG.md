# 📜 CHANGELOG

`SNACK_BETTING_V2.md` 명세에 따른 v2 확장 작업 진행 이력입니다.

브랜치: `claude/expand-game-version-VO7yQ`

---

## 🎨 UI

### 📱 하단 네비게이션 가로 스크롤 보강
- 네비 버튼이 모바일 화면 폭보다 넓어지면 가로 스크롤되도록 `.bottom-nav`에 `flex-wrap: nowrap`(줄바꿈 방지)과 `max-width: 100vw`(뷰포트 초과 방지)를 명시. 기존 `overflow-x:auto` + 버튼 `flex:0 0 auto`와 합쳐 좁은 화면에서도 버튼이 찌그러지지 않고 스크롤된다.
- 파일: `style.css`.

## ✨ 기능 추가

### 🏅 업적 확장 (6 → 20개, 난이도 3단계)
- 기존 6개가 전부 뉴비용이라 중·상급 14개를 추가하고 **초급·중급·상급** 3단계로 그룹화했다. 게임들이 이미 쌓는 유저 카운터로만 판정하므로 게임 파일은 건드리지 않았다.
- 신규 업적:
  - 중급: 🔥 꾼(홀짝 3연승, 기존), 🎰 슬롯 중독(50판), 🔵 플린코 마니아(50판), 🃏 하이로우 도전자(카드 30뒤집기), ♠️ 블랙잭 단골(카드 40장), 🧸 집게 장인(30시도), 🆘 단골 구조대(5회).
  - 상급: 💎 큰손(1,000코인), 🏦 억만장자(5,000코인), 🎮 게임 마스터(누적 200회 플레이), 🏆 도감 마스터(인형 도감 3회), 🔥 연승 행진(홀짝 5연승), ⚡ 연승의 신(7연승), 🐳 복권 큰손(30장), 🎲 만물박사(10종 전 게임).
- 구조 개선: 업적을 `{cur(u), max, tier}` 선언형으로 정리해 `checkAchievements`가 공통 루프로 판정하고, 화면/관리자 패널 모두 난이도별 섹션으로 렌더. `totalCoins`는 운세 카드에서 덮어써져 신뢰할 수 없어 누적 지표로 쓰지 않고 게임별 카운터 합산으로 대체.
- 파일: `achievements.js`.

## 🗑️ 기능 제거

### 🏆 토너먼트 · 🎁 추첨 제거
- 두 기능 모두 자동 운영이 없어 관리자가 매번 수동으로 굴려야 했고 사실상 방치 상태라 완전히 제거했다.
- 삭제: `tournament.js`, `raffle.js`.
- 정리: `index.html`(페이지·전체 네비 버튼·관리자 패널·스크립트 include), `ui.js`(탭 라우팅·토글 매핑), `store.js`(기본 상태·동기화·렌더 분기), `admin.js`·`admin_v2.js`(패널 호출·토글 메타·로그 라벨/카테고리), `achievements.js`(게임 키), 보안 규칙(`store/tournament`, `raffles/`)과 관련 문서(README·security-rules README).

## 🐛 버그 수정

### 🧸 인형뽑기 — 확정(천장) 시스템 제거
- 변경: 연속 실패가 쌓이면 다음 시도를 강제 성공시키던 **확정/천장(pity)** 기능을 제거. 이제 매 시도가 순수 성공률(45%)로 독립 판정된다.
- 제거: `CLAW_PITY` 상수, `missStreak` 추적·강제 성공(`forced`) 로직, "확정까지 N회/다음 확정!" 게이지 UI.
- 파일: `claw.js`, `index.html`, `README.md`.

### 🎲 홀짝 — 랜덤 전용으로 단순화 + 베팅/라운드 진행 정상화
- 변경: 결과 결정 방식을 **항상 50:50 무작위**로 고정. 관리자의 결과 사전 선택(어드민 모드)·홀 확률(oddProb) 조정 기능을 모두 제거해 관리자가 결과를 조작할 수 없게 했다.
- 베팅 미동작 원인: 기본 모드가 `admin`이라 관리자가 결과를 미리 골라야만 베팅이 열렸는데, 이 절차가 막히면 유저가 베팅 자체를 할 수 없었다. 결과 결정 분기(mode/oddProb/pendingResult)도 코드 곳곳에 흩어져 라운드 진행이 불안정했다.
- 수정:
  - `holdjak.js`: 모드 토글·홀 확률 입력·결과 사전 선택 UI 및 `hjPreSelect`/`adminSetHJMode`/`adminSetHJOddProb` 제거. 베팅 오픈은 바로 `open` 상태로 진입, 마감 시 50:50 무작위로 결과 공개·정산. 카운트다운 종료 자동 정산도 무작위로 통일.
  - `autoschedule.js`: 자동 운영 시 결과를 50:50 무작위로 정산하도록 단순화(`oddProb`/`pendingResult`/`mode` 의존 제거).
  - `store.js`: holdjak 기본 데이터에서 `pendingResult` 제거.
- 유지: 당첨 배율(`multiplier`)은 관리자가 계속 설정 가능(결과 조작이 아닌 배당 설정).
- 자동 운영: 경마/복권과 동일하게 **전역 운영 시간 ON + 홀짝 자동 운영 참여 ON**이면 운영 시간대 안에서 라운드가 스스로 오픈 → 50초 베팅 → 50:50 무작위 결과 → 다음 라운드로 연속 진행됩니다.
- 스케줄러 결함 수정: `tickHoldjakSchedule`에서 자동 참여 OFF(수동 모드)인데도 결과 공개 8초 뒤 스케줄러가 라운드를 다음으로 넘겨버려 관리자 수동 진행을 방해하던 문제 해결 — 자동 참여 가드를 라운드 전환 분기보다 위로 이동해, 자동 OFF면 스케줄러가 홀짝에 관여하지 않도록 했다.
- 파일: `holdjak.js`, `autoschedule.js`, `store.js`, `README.md`.

### 🔵 플린코 — 항상 양끝(×10)으로만 떨어지던 문제
- 증상: 공을 넣기만 하면 약 95% 확률로 슬롯 0/8(×10)에 안착, 가운데 슬롯이 거의 안 나옴.
- 원인: 행별 시드를 `${user}:${dropCount}:${Date.now()}:${r}` 처럼 행 인덱스 `r`을 **맨 뒤**에 붙였는데, FNV-1a 해시는 긴 공통 접두사 + 마지막 글자만 다르면 출력값이 거의 동일해진다. 결과적으로 8개 행 롤이 전부 같은 방향(모두 ≥0.5 또는 모두 <0.5)으로 쏠려 항상 양끝 슬롯에만 도달.
- 수정: 행 인덱스를 시드 **앞**으로 이동(`${r}:${dropSeed}`). 앞쪽 바이트 차이가 FNV avalanche로 전체 해시에 전파되어 각 행이 독립적으로 결정 → 정상 이항분포(가운데 ≈27%, 양끝 ≈0.4%) 복원.
- 파일: `plinko.js`.

---

## ✅ v2 작업 완료 현황 (11/11)

| # | 작업 | 상태 | 커밋 |
|---|------|------|------|
| 0 | v1 프로젝트 파일 import (baseline) | ✅ | `326f3a9` |
| 1 | 하단 네비 스크롤 + 새 게임 탭 4개 | ✅ | `7233d43` |
| 2 | 게임 ON/OFF 토글 시스템 | ✅ | `24dc8f2` |
| 3 | 관리자 대시보드 v2 골격 (placeholder) | ✅ | `94ffae6` |
| 4 | 유저 코인/볼 ± 조정 + adminLogs 기록 | ✅ | `2d1f7a2` |
| 5 | 공지 시스템 (실시간 배너 브로드캐스트) | ✅ | `354da1d` |
| 6 | 실시간 관리자 로그 + 카테고리 필터 | ✅ | `db328b4` |
| 7 | 🎡 룰렛 (admin 스핀 + 휠 애니메이션) | ✅ | `75e1785` |
| 8 | 🐎 경마 (3~6마리 + 트랙 애니메이션) | ✅ | `46b5136` |
| 9 | 🎟️ 복권 (6/45 + 공 순차 등장) | ✅ | `19dc1c2` |
| 10 | 📈 주식 (스파크라인 + 자동 틱) | ✅ | `e10230e` |
| 11 | RTDB Security Rules + 가이드 | ✅ | `5835ae4` |

---

## 작업별 상세

### 작업 1 — 하단 네비 스크롤 + 12탭
`7233d43` feat(nav): make bottom nav horizontally scrollable & add 4 upcoming tabs

- `.bottom-nav` `flex: 1` → `overflow-x: auto` + `flex: 0 0 auto` (12탭 수용)
- scroll-snap, 스크롤바 숨김
- 8개 페이지 nav 블록에 🎡룰렛 🐎경마 🎟️복권 📈주식 4개 탭 추가
- `showTab()`에서 새 4개 탭은 "곧 오픈 예정" 토스트 (이후 작업 7~10에서 활성화)

### 작업 2 — 게임 ON/OFF 토글 시스템
`24dc8f2` feat(admin): add game ON/OFF toggle system (gameToggles)

- `store.gameToggles`: 8개 게임 (snack/holdjak/slot/pvp/roulette/horserace/lottery/stock)
- `DEFAULT_GAME_TOGGLES`: 기존 게임 ON, 신규 게임 OFF
- `isGameOn(key)` 헬퍼
- `admin_v2.js` 신규 — `GAME_TOGGLES_META`, `renderGameToggles()`, `setGameToggle()`
- `showTab()`: 토글 OFF 게임 진입 차단 + 토스트 (관리자 통과)
- 관리자 페이지 최상단에 2x4 토글 그리드 카드 추가

### 작업 3 — 관리자 대시보드 v2 골격
`94ffae6` feat(admin): add notice & admin logs sections (v2 dashboard skeleton)

- 명세 섹션 4-4 (공지) / 4-5 (실시간 로그) placeholder 컨테이너
- `renderNoticeSection()` / `renderAdminLogs()` 빈 함수 (작업 5/6에서 채움)
- `renderAdmin()`에서 두 함수 호출 추가
- 4-1 토글은 작업 2에서, 4-2 유저는 기존 page-admin-users로 분리, 4-3 자동 게임은 작업 7~10에서

### 작업 4 — 유저 코인/볼 ± 조정 + adminLogs
`2d1f7a2` feat(admin): add user coin/balls ± delta adjustment + admin action logs

- `logAdminAction(action, detail)` 헬퍼 — `adminLogs/{logId}` push (Firebase + localStorage)
- `getAdminId()`: 관리자 식별 (email 또는 fallback)
- `adminAdjustCoins(uid)` / `adminAdjustBalls(uid)`: prompt → ±delta → 트랜잭션
- `admin.js renderAdminUsers()`: 각 행에 ± 버튼 추가 (grid 76px 셀)
- `adminSetCoins`/`adminSetBalls`/`removeUser`에 로그 기록 추가
- 액션 타입: `coin_set / coin_adjust / balls_set / balls_adjust / user_remove`

### 작업 5 — 공지 시스템
`354da1d` feat(notice): real-time notice broadcast system

- `notices/{noticeId}: { title, body, createdAt, createdBy, isActive }` (root level)
- `ui.js`: 글로벌 `escHtml()`, `renderNoticeBanner()` — 최신 활성 공지 1건 상단 fixed
- `body.has-notice` 클래스로 헤더 padding 자동 조정
- `store.js`: `startNoticesSync()` onValue watch + fallback localStorage 복원
- `admin_v2.js`: `renderNoticeSection()` 실구현, `sendNotice / deactivateNotice / deleteNotice`
- 모든 액션 자동 로그 (`notice_send / notice_off / notice_delete`)

### 작업 6 — 실시간 관리자 로그
`db328b4` feat(admin): real-time admin logs panel with category filters

- `LOG_FILTERS` 5종: 전체 / 코인·볼 💰 / 게임 🎰 / 공지 📢 / 기타 🔧
- `ACTION_LABELS` 한글 매핑, `CATEGORY_COLORS` 태그 색상
- `getLogCategory(action)`: prefix 매칭 자동 분류
- `renderAdminLogs()` 실구현 — 필터 버튼 (카테고리별 카운트) + 최신 50건 표시
- `store.js`: `startAdminLogsSync()` — `adminLogs` 노드 onValue (관리자만 읽기)
- `logAdminAction`의 fallback을 별도 `snackbet_adminLogs` localStorage 키로 정리

### 작업 7 — 🎡 룰렛
`75e1785` feat(roulette): add roulette game with admin-driven spinning

- 데이터: `store.roulette = { round, status, result, closedAt, history }`
- 베팅: red/black/odd/even/low/high (×2), number 0~36 (×36)
- 한 라운드에 여러 베팅 가능 (`users/{uid}/rouletteBets/{round} = [...]`)
- 흐름: admin 스핀 → status="spinning" + result + closedAt → 4.5초 휠 회전 → 첫 클라이언트가 done 전환 트랜잭션 + 정산
- CSS conic-gradient 휠 + `rotate(1440deg)` cubic-bezier 애니메이션

### 작업 8 — 🐎 경마
`46b5136` feat(horserace): add horse race game with synced track animation

- 데이터: `store.horserace = { round, status, horses: [{id, name, emoji, odds}], winner, history }`
- 3~6마리 가변, 관리자가 이모지/이름/배당 편집
- 우승마 결정: 가중치 `1/odds` 자동 또는 관리자 수동 지정
- 진행도: `_hash01(seed)` 기반 deterministic — winner 5.5초에 100%, 나머지 55~93%
- 트랙 바 100ms 갱신 + 5.5초 후 done 트랜잭션 + 정산 (`amount × odds`)

### 작업 9 — 🎟️ 복권
`19dc1c2` feat(lottery): add 6/45 lottery with sequential ball reveal animation

- 데이터: `store.lottery = { round, status, numbers, payouts, ticketPrice, history }`
- 1~45 중 6개 선택 (수동/자동), 한 라운드 여러 티켓 가능
- 기본 배당: 6개 ×500 / 5개 ×50 / 4개 ×10 / 3개 ×3 (관리자 변경 가능)
- 번호별 색상: 1~10 노랑 / 11~20 파랑 / 21~30 빨강 / 31~40 회색 / 41~45 초록
- 추첨 시 6.5초간 공 순차 등장 (1초 간격, scale 0→1 cubic-bezier)
- 일치 번호는 티켓에서 강조 표시

### 작업 10 — 📈 주식
`e10230e` feat(stock): add stock/coin market with sparkline charts & auto-tick

- 데이터: `store.stockMarket = { assets, lastUpdated, volatility }`
- `users/{uid}/stockPositions/{assetId} = { qty, avgPrice }`
- 기본 4종목: 🍀 럭키샵 / 🍕 피자집 / 🎮 게임코인 / 💎 다이아
- 매수: 평균 단가 가중평균 갱신 / 매도: 보유 0 시 노드 삭제
- 시세 변동: ±volatility 랜덤 (기본 ±15%), 최근 10개 history 유지
- 관리자: 종목 편집 (이모지/이름/가격), 변동폭 설정, 수동 틱, 30초 자동 틱
- SVG polyline 스파크라인 (시작→끝 방향으로 색상)

### 작업 11 — RTDB Security Rules
`5835ae4` docs(rules): add RTDB security rules + admin setup guide

- 명세 섹션 7의 Firestore Rules → RTDB 문법으로 변환
- `security-rules/database.rules.json`: Firebase 콘솔에 복붙
- `security-rules/README.md`: 적용 가이드 + 권한 매트릭스 + 검증 시나리오
- `/admins/{uid}: true` 노드 기반 관리자 식별 (콘솔에서 수동 등록)
- 명세 차이점: `bets/{uid}` 분리 없음, `isAdmin()` 헬퍼 불가 (inline 사용)

---

## 🧪 미검증 항목 (PR 머지 전 권장)

이 작업은 코드 수준에서 완료되었으나, 실제 Firebase 환경에서 다음 항목들을 수동 검증하면 좋습니다.

- [ ] 멀티 브라우저로 룰렛/경마/복권 라운드 동시 진행 → 정산 1회만 발생 (멱등성)
- [ ] 자동 게임 4종 모두 status 전환 시 모든 클라이언트 동기 애니메이션
- [ ] 공지 배너 발송/비활성 즉시 반영
- [ ] 관리자 로그가 5종 필터별로 정상 분류
- [ ] 게임 토글 OFF 시 일반 유저 진입 차단 (관리자는 통과)
- [ ] 주식 자동 틱 (관리자 페이지 떠나도 동작 안 함 — 정상 동작)
- [ ] `security-rules/database.rules.json` 적용 후 권한 시나리오 검증
- [ ] PvP 가위바위보 정상 진행 (작업 4번에서 admin 패널은 영향 없음)

---

## 📝 향후 작업 후보 (명세 외)

명세서에 없지만 검토할 만한 후속 작업:

- Cloud Functions로 정산 로직 이전 → 클라이언트 부정행위 차단
- 주식 자동 틱을 클라이언트 폴링 대신 서버 스케줄러로
- 라운드 히스토리가 너무 길어지면 cap 처리 또는 별도 노드로 분리
- 모바일 PWA 매니페스트 + 오프라인 캐시
- 어드민 로그 페이지네이션 (현재 최신 50건만 표시)

---

_v2 명세서 원본: [`SNACK_BETTING_V2.md`](./SNACK_BETTING_V2.md)_

---

## 🔧 v2 이후 후속 패치

v2 명세 외, 실사용 피드백 기반으로 추가된 개선/수정 사항입니다.

### 인증 / 가입
- `0e79789` feat(auth): 신규 가입 시 초대코드 게이트 추가
- `594b27b` chore(rules): 초대코드 저장을 위해 `store/settings` 관리자 write 허용
- `3e6e3b5` fix(auth): 새로고침 시 익명 UID 보존
- `78ac2b1` fix(auth): anon-uid 초기화 완료 전 로그인 실패하지 않도록 대기

### 자동 게임 스케줄
- `0a6e566` feat(admin): 경마/복권 자동 실행 스케줄 (시간대 + 주기) 추가
- `ead1bba` fix(scheduler): racing/drawn 상태에 멈춘 라운드 해제 + 저장된 스케줄 표시
- `b993561` feat(betting): 자동 실행 스케줄 + 룰렛 per-user 스핀(50코인 수수료) 전환

### 베팅 UX
- `57b4c64` feat(betting): 새 베팅 윈도우 시작 시 이전 베팅 자동 환불 + 운세 추첨 시간 연장
- `1a0a5ae` feat(bet-ui): +/- 버튼 외에 직접 숫자 입력 허용
- `cf879f8` feat(holdjak): 결과 공개 후 다음 라운드로 자동 진행

### 관리자
- `7a2ca05` feat(admin): 메인 관리자 페이지에 간식별 베팅 내역 표시
- `cbce38f` chore(firebase): Firebase 프로젝트를 `snack-mini-game`으로 전환

### 신규 게임
- **🎁 추첨 (raffle)** — 관리자가 상품·참가비·당첨자 수를 설정해 추첨 이벤트 생성. 유저가 응모하면 코인이 차감되고, 관리자가 추첨하면 Fisher–Yates 셔플로 랜덤 N명 선정. 취소 시 응모자 코인 자동 환불.
  - 데이터: `raffles/{raffleId}: { title, prize, entryCost, maxWinners, status, entries: {uid: {nick,ts}}, winners: [...] }`
  - 파일: `raffle.js` (신규), `index.html` (page-raffle 추가), `admin.js` (관리 패널 호출), `admin_v2.js` (로그 라벨)
  - 보안 규칙: `raffles/` 노드 추가 (auth 사용자 read/write — 룰렛/경마/복권과 동일 정책)

### 주식 상장폐지
- `1885bd8` feat(stock): 가격 1에서 3틱 연속 시 상장폐지
  - 가격 ≤ 5일 때 가산 지터 추가 — 정수 반올림 바닥 트랩 회피 (`1 × 1.15 → 반올림 → 1` 무한 정체 해결)
  - 종목별 `lowStreak` 추적, streak ≥ 3이면 상장폐지
  - 상장폐지 시 보유자에게 `lastPrice × qty × 0.5` 트랜잭션 환불
  - `lowStreak ≥ 1`인 종목 카드에 'risk' 배지 표시
  - 주식 페이지에 최근 상장폐지 로그(유저별 환불액) 표시 + 어느 페이지에서나 뜨는 토스트 알림
  - 데이터: `stockMarket.delistings: [{ ts, assetId, name, lastPrice, refunds: {uid: amount} }]`, `stockMarket.assets[].lowStreak`

### 🏆 토너먼트 (1:1 PvP 대체)
- 기존 1:1 PvP는 "일부러 져주기"로 특정 계정에 코인을 직송할 수 있어 다중계정 몰아주기 통로였음 → **완전 제거**하고 싱글 엘리미네이션 토너먼트로 교체.
  - 참가비를 모아 상금풀 적립 → 무작위 브래킷 배정 → 라운드별 가위바위보 → 우승자(설정 시 준우승 %) 분배. 상대를 고를 수 없어 직송이 구조적으로 불가, 참가비 소각으로 알트 farming 이득도 감소.
  - 흐름: 관리자 모집 시작(`registering`) → 유저 참가(코인 차감·풀 적립) → 관리자 시작(`active`, `buildBracket`로 부전승 포함 대진 생성) → next 포인터로 승자 자동 전파 → 결승 종료 시 `paid` 플래그 트랜잭션으로 멱등 정산. 무승부는 자동 재대결, 60초 미선택은 기권 패(둘 다 미선택은 랜덤).
  - 데이터: `store.tournament = { status, entryCost, prizePool, runnerUpPct, participants, matches:{ [id]:{round,a,b,choiceA,choiceB,winner,status,next,nextSlot,isFinal} }, championUid, runnerUpUid, paid }`
  - 파일: `tournament.js`(신규, `pvp.js` 삭제), `index.html`(page-tournament + nav/관리자 패널), `store.js`·`ui.js`·`admin.js`·`admin_v2.js`(pvp→tournament 배선), 보안규칙 `store/tournament`.
  - 관리자 도구: 참가 모집/시작/취소(전원 환불), 진행 중 강제 판정·무효화(전원 환불).

### 게임 알림 / 연출
- `580e103` feat(horserace): 라운드 정산(done) 시 베팅자에게 승/패 토스트 알림 (페이지 무관, 첫 동기화는 스킵해 묵은 결과 스팸 방지)
- `9757cd5` polish(horserace,stock):
  - 경마: 각 마리 카드에 베팅 인원/코인/점유율 표시
  - 경마: 트랙 애니메이션에 감쇠 사인 지터 추가 (역전 연출)
  - 경마: 기본 이모지 🦓 → 🐎 교체
  - 주식: 30초 자동 틱은 어드민 로그에 기록하지 않음 (4시간당 480건 폭주 방지)

### 🕒 전역 운영 시간 통합
- 게임마다 따로 들고 있던 운영 시간대를 `settings.operatingHours = {enabled, startHour, startMin, endHour, endMin}` 단일 전역 윈도우로 통합. 경마·복권·홀짝·베팅이 모두 이 시간대를 공유한다.
  - 게임별 `schedule`은 **참여 토글(`enabled`) + 라운드 주기(`intervalMin`)** 만 남기고 시간 필드는 제거 (홀짝/베팅은 `enabled`만).
  - 자동 운영 조건 = 전역 `operatingHours.enabled`(마스터) **and** 게임별 `schedule.enabled`(참여). 스케줄러 tick·트랜잭션 가드 모두 `isOperatingNow()` 기준으로 통일.
  - 관리자 페이지에 `🕒 전역 운영 시간` 카드 신설(`renderOperatingHoursEditor`/`saveOperatingHours`), 게임별 에디터는 시작/마감 입력 제거 → 참여 토글 + 주기만 노출.
  - 현황판 리더보드 상단에 운영 상태 배너 추가 — 운영 중: "종료까지", 대기: "다음 운영까지" `HH:MM:SS` 1초 카운트다운 (자정 넘김·24시간 운영 처리).
  - 어드민 로그 액션 `operating_hours` 추가.
  - 파일: `store.js`(데이터 모델·`isBettingOpen`), `autoschedule.js`(헬퍼·tick·에디터), `admin.js`·`admin_v2.js`·`betting.js`·`holdjak.js`·`index.html`.
