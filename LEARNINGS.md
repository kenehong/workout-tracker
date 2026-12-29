# Learnings - Workout Tracker

- v3부터 빌드 없음 — React/Vite/Dexie 제거. 정적 파일만 Pages로 배포.
- Pages 경로는 `/workout-tracker/` — manifest/sw는 상대 경로(`./`) 사용.
- v2의 vite-plugin-pwa SW도 `sw.js` 같은 경로라 새 SW가 대체하고, activate에서 옛 workbox 캐시를 지움.
- 세션 date는 'YYYY-MM-DD' 문자열(로컬 날짜).
- v1–v2 무게 단위는 lbs. 가져온 기록의 `lifts: [[weight, reps], ...]`는 캘린더 날짜 선택 시 최고 세트로만 표시.