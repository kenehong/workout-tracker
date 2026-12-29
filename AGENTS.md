# Workout Tracker

> 계정, 서버, 클라우드 없이 로컬에서만 동작하는 미니멀 운동 로거

## Core UX Flow

1. 진입: 첫 실행 시 Setup → 루틴(로테이션) 구성
2. 핵심 액션: 홈(캘린더)에서 "Start — {운동명}" → 세트 체크 → 60초 휴식 → 다음 세트 → Finish
3. 결과: 홈 캘린더에 운동한 날 표시, 월별 횟수 + 주간 평균

## Philosophy

- 기록만 한다 — 분석, SNS, 광고, 계정 없음
- 오프라인 우선 — localStorage 저장, 데이터 외부 전송 없음
- 인터페이스 최소화 — 필요한 것만, 불필요한 기능 추가 금지
- PWA 설치 가능

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | Vanilla JS (`app.js`), CSS in `index.html`, 빌드 없음 |
| Data | localStorage `workout.v1` — `{ routine, hist: { 'YYYY-MM-DD': { ex, sets, rests, dur, lifts? } }, session }` |
| Offline | `sw.js` cache-first — 셸 파일 변경 시 `VERSION` 올리기 |
| Deploy | GitHub Actions → Pages (`node check.mjs` 후 정적 파일 업로드) |

## Critical Rules

- 데이터는 기기에만 저장 — 서버/클라우드 연동 절대 금지
- 루틴이 없으면 Setup으로 이동
- 휴식은 60초 고정, 초과 시 overtime 표시
- 세트 0개로 끝낸 날은 기록하지 않음
- v1–v2 데이터(IndexedDB `WorkoutTrackerDB`)는 localStorage가 비어 있을 때 한 번만 가져옴 — 옛 DB는 삭제하지 않음
- 순수 로직은 `app.js`에서 export하고 `check.mjs`로 검증

## Persona

- **Target user**: 헬스장에서 스마트폰으로 세트를 기록하는 일반인
- **Tone**: 군더더기 없이 빠름 — 운동 중에 앱과 씨름하지 않도록
- **Language**: UI는 영어, 내부 주석/문서는 한국어 혼용 가능