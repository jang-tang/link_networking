# LINK UP — Link Demo Day 네트워킹 앱 (v2)

청소년 창업 행사 Link Demo Day(2026-12-12 종료. 등록 약 113명이었으나 네트워킹 전에 상당수 이탈 → 참여율은 가입자 90명 기준으로 쓸 것) 현장용 모바일 웹. 사용자와는 **한국어**로 소통.

## 구조
- Cloudflare Workers + D1, 프레임워크·빌드 없음. 서버가 HTML 생성, form POST + PRG, JS는 보조(app.js).
- `cloud/worker.mjs` 라우터(GET/POST) · `cloud/lib/views.mjs` 참가자 화면 · `admin.mjs` 운영자 화면/액션
- `data.mjs` 투자·순위(정합성 핵심) · `auth.mjs` PBKDF2 + HMAC 쿠키 · `html.mjs` 이스케이프 템플릿(`html```, `raw()`)
- `questions.mjs` 대화카드(id는 talk_note.qid로 저장 → **id 변경 금지**). 카드 순서는 `questionOrder(a,b)`: 두 사람마다 고정 셔플(양쪽이 같은 순서, `/talk?q=`는 이 순서의 위치)
- `cloud/public/` style.css, app.js, screen.html/js(대형 화면 `/screen`, 데스크톱 16:9 기준), qr.js(자체 QR 생성기)
- 마이그레이션 `cloud/migrations/000N_*.sql` (추가만, 기존 테이블 삭제 금지)
- `app.py`, `모의투자 실행.command`, `archive/v1/` 은 v1 유물(동아리 단위). v2와 무관

## 핵심 규칙
- 투자 = 개인 지갑(참가자 누구나, event.budget = 1인당 투자금). 투자 가능액 = budget − person.sent. 내 팀 프로젝트에는 투자 불가. 받는 단위 = 프로젝트(project.received), 받은 돈은 재투자 불가
- 우승 = 받은 투자금 합계. 투자 1건 = D1 batch(조건부 person.sent 증가 → trade insert → received 증가), ticket으로 중복 방지
- 서비스 이름 **LINK UP**. 화면 용어는 **커피챗**(개인 교류 순위도 '커피챗 TOP 10', 코드/DB는 talk). 사람 프로필에서 1:1로만. A가 B의 답을 한 줄 기록(talk_note). 커피챗한 사람 수 = 같은 질문을 두 사람이 서로 기록한(A→B, B→A 둘 다 있는) 질문이 3개(TALK_MIN_Q) 이상인 상대 수
- 커피챗 집계는 기록할 때 저장(`talkAfterWrite`: talk_pair 양방향 + person.talk_count/talk_written/talk_reached). 화면·API에서 talk_note 자기 조인·전체 count 금지(행사 당일 D1 하루 9천만 행 읽음). 계정 삭제 등 일괄 변경 뒤에는 `talkRebuild`
- 3명 이상 → 럭키드로우 번호(person.lucky_no, 기록 batch 안에서 부여). 인스타는 양쪽 모두 교환을 눌러야(insta_share 쌍방) 보임
- 결과 발표(phase=ended): event.stage invest→talk→lucky. talk/lucky로 넘어가면 커피챗 기록 마감(talkClosed). 커피챗 순위는 동점 없이 정렬, 럭키드로우는 TOP 10 제외 2명
- 가입 시 개인정보 동의 필수(consent_at). 미동의 계정은 /consent로. 보유기간 문구는 views.mjs CONSENT_RETENTION
- 디자인: 브랜드 보라 #5941F5 / 연보라 #8B6BFF·#B9A9FF, Pretendard. **노란색 사용 금지**. 로고는 `link-mark.svg`(밝은 배경)·`link-mark-white.svg`(어두운 배경)

## 배포
- **현재 배포 내려감**(2026-12-13 Worker 삭제, 주소 404). D1 `link-demo-day-event`는 데이터 보존, 0007 마이그레이션은 원격 미적용. 최종 백업 `backup-2026-12-13-final.sql`
- 운영 주소였던 곳: https://link-demo-day.linknetworking-pj.workers.dev (사용자 본인 Cloudflare 계정). GitHub: jang-tang/link_networking
- 재배포: `npx wrangler@4 d1 migrations apply link-demo-day-event --remote` → `npx wrangler@4 deploy`
- 로컬: `npx wrangler@4 d1 migrations apply link-demo-day-event --local && npx wrangler@4 dev` (`.dev.vars`: ADMIN_CODE=local-admin)
- 비밀값 변경 직후 수 초간 세션이 풀릴 수 있음 → 행사 중 변경 금지
