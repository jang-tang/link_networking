# Link Demo Day 네트워킹 앱 (v2)

청소년 창업 행사 Link Demo Day(2026-12-12, 약 150명) 현장용 모바일 웹. 사용자와는 **한국어**로 소통.

## 구조
- Cloudflare Workers + D1, 프레임워크·빌드 없음. 서버가 HTML 생성, form POST + PRG, JS는 보조(app.js).
- `cloud/worker.mjs` 라우터(GET/POST) · `cloud/lib/views.mjs` 참가자 화면 · `admin.mjs` 운영자 화면/액션
- `data.mjs` 투자·순위(정합성 핵심) · `auth.mjs` PBKDF2 + HMAC 쿠키 · `html.mjs` 이스케이프 템플릿(`html```, `raw()`)
- `questions.mjs` 대화카드(id는 talk_note.qid로 저장 → **id 변경 금지**)
- `cloud/public/` style.css, app.js, screen.html/js(대형 화면, `/screen`)
- 마이그레이션 `cloud/migrations/000N_*.sql` (추가만, 기존 테이블 삭제 금지)
- `app.py`, `모의투자 실행.command`, `archive/v1/` 은 v1 유물(동아리 단위). v2와 무관

## 핵심 규칙
- 투자 단위 = 프로젝트(팀). 팀원 누구나 팀 지갑 사용. 투자 가능액 = budget − sent(받은 돈 재투자 불가)
- 우승 = 받은 투자금 합계. 투자 1건 = D1 batch(조건부 sent 증가 → trade insert → received 증가), ticket으로 중복 방지
- 대화카드는 사람 프로필에서 1:1로만. A가 B의 답을 한 줄 기록(talk_note). 대화한 사람 수 = 기록이 오간 서로 다른 상대 수
- 디자인: 브랜드 보라 #5941F5 / 연보라 #8B6BFF·#B9A9FF, Pretendard. **노란색 사용 금지**. 로고는 `link-mark.svg`(밝은 배경)·`link-mark-white.svg`(어두운 배경)

## 배포
- 운영: https://link-demo-day.linknetworking-pj.workers.dev (사용자 본인 Cloudflare 계정). GitHub: jang-tang/link_networking
- `npx wrangler@4 d1 migrations apply link-demo-day-event --remote` → `npx wrangler@4 deploy`
- 로컬: `npx wrangler@4 d1 migrations apply link-demo-day-event --local && npx wrangler@4 dev` (`.dev.vars`: ADMIN_CODE=local-admin)
- 비밀값 변경 직후 수 초간 세션이 풀릴 수 있음 → 행사 중 변경 금지
