import { html, raw, won, tags, tagKey, initials, hue, ago } from './html.mjs';
import { available, LUCKY_MIN, TALK_MIN_Q } from './data.mjs';
import { CATEGORY, questionOrder } from './questions.mjs';

const talkBadge = (n) => (n ? html`<span class="talk-count">커피챗 ${n}명</span>` : '');

const ASSET_V = '9';
export const ROLE_OPTIONS = ['기획·PM', '개발', '디자인', '마케팅·브랜딩', '리서치·데이터', '하드웨어', '콘텐츠', '아직 탐색 중'];
// 관심 분야 예시: 언론·창업 미디어에서 자주 쓰는 분야명 + 최근 창업씬에서 많이 언급되는 키워드
export const TAG_SUGGESTIONS = ['AI', 'AI 에이전트', '생성형 AI', '데이터', 'SaaS', '노코드', '사이버보안', '딥테크', '로보틱스', '반도체',
  '우주항공', '바이오', '헬스케어', '디지털헬스', '에듀테크', '핀테크', '블록체인·웹3', '기후테크', '환경·ESG', '소셜임팩트',
  '모빌리티', '푸드테크', '애그테크', '커머스', 'D2C 브랜드', '뷰티테크', '펫테크', '에이징테크', '콘텐츠', '크리에이터 이코노미',
  '숏폼', 'K-컬처', '게임', 'XR', '하드웨어·IoT', '디자인', '마케팅', '투자'];
const PROJECT_TAGS = ['AI', 'SaaS', '에듀테크', '핀테크', '헬스케어', '기후테크', '소셜임팩트', '커머스', '콘텐츠', '게임', '하드웨어·IoT', '로보틱스', '모빌리티', '푸드테크', '바이오', '디자인'];

const icons = {
  projects: '<path d="M4 5h16v14H4z"/><path d="M4 9h16M9 9v10"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.7-3.3 3-5 5.5-5s4.8 1.7 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.3.1 4 1.6 4.7 4.8"/>',
  talk: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  ranking: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
  me: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6"/>',
};
const icon = (name) => raw(`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`);

function statusPill(event) {
  if (event.phase === 'setup') return html`<span class="pill">투자 오픈 전</span>`;
  if (event.open) {
    return html`<span class="pill is-live"><i></i>투자 진행 중${event.closes_at
      ? html` <b data-countdown="${event.closes_at}"></b>` : ''}</span>`;
  }
  return html`<span class="pill is-closed">투자 마감</span>`;
}

export function layout({ title = '', event, me, tab, body, flash, bare = false, wide = false }) {
  const nav = me && !bare ? html`<nav class="tabs" aria-label="주요 메뉴">
    ${[['projects', '/projects', '프로젝트'], ['people', '/people', '사람들'],
      ['ranking', '/ranking', '순위'], ['me', '/me', '나']].map(([key, href, label]) =>
      html`<a href="${href}" class="${tab === key ? 'is-on' : ''}" ${tab === key ? raw('aria-current="page"') : ''}>${icon(key)}<span>${label}</span></a>`)}
  </nav>` : '';
  return html`<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#f3f2ef"><title>${title ? `${title} · LINK UP` : 'LINK UP'}</title>
<link rel="icon" href="/link-mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/style.css?v=${ASSET_V}"><script src="/app.js?v=${ASSET_V}" defer></script></head>
<body class="${me && !bare ? 'has-tabs' : ''} ${wide ? 'is-wide-page' : ''}" ${event ? raw(`data-state="${event.key}"`) : ''}>
<header class="top"><a class="brand" href="${me ? '/projects' : '/'}"><img src="/link-mark.svg" alt="" width="26" height="26"><span>LINK UP</span></a>
${event ? html`<div class="top-status">${statusPill(event)}</div>` : ''}</header>
<div class="state-banner" data-state-banner hidden><span>행사 상태가 바뀌었어요</span><button type="button" data-reload>새로고침</button></div>
<main class="page ${wide ? 'is-wide' : ''}">${flash ? html`<p class="flash ${flash.kind || ''}" role="status">${flash.text}</p>` : ''}${body}</main>
${nav}</body></html>`;
}

// ---------- 시작 / 가입 / 로그인 ----------
export function welcome(event) {
  return html`<section class="hero">
    <img class="hero-mark" src="/link-mark.svg" alt="" width="120" height="120">
    <p class="eyebrow">LINK UP · 2026 NETWORKING</p>
    <h1>프로젝트로 만나고,<br>사람으로 이어지는</h1>
    <p class="lead">관심 가는 프로젝트에 모의투자하고, 나와 겹치는 사람을 찾아 먼저 말을 걸어 보세요.</p>
    <ol class="steps">
      <li><b>01</b><span>가입하고 프로필 한 줄 남기기</span></li>
      <li><b>02</b><span>프로젝트 둘러보고 내 지갑으로 투자</span></li>
      <li><b>03</b><span>사람들 탭에서 1:1 커피챗으로 말 걸기</span></li>
      <li><b>04</b><span>3명 이상과 커피챗하면 럭키드로우 응모</span></li>
    </ol>
    <div class="hero-actions"><a class="btn primary" href="/signup">시작하기</a><a class="btn ghost" href="/login">이미 계정이 있어요</a></div>
    <p class="fine">참가자 모두에게 가상 투자금 ${won(event.budget)}이 주어져요. 가장 많은 투자를 받은 프로젝트가 우승합니다.</p>
  </section>`;
}

const field = (label, input, hint = '') => html`<label class="field"><span class="label">${label}</span>${input}${hint ? html`<small>${hint}</small>` : ''}</label>`;
const errorBox = (error) => (error ? html`<p class="flash is-error" role="alert">${error}</p>` : '');

// 개인정보 수집·이용 동의(가입 화면과 기존 계정용 동의 화면에서 공통 사용)
const CONSENT_RETENTION = '행사 종료 후 30일 이내 파기';
function consentBox(values = {}) {
  return html`<div class="consent">
    <details><summary>개인정보 수집·이용 안내 <small>펼쳐 보기</small></summary>
      <dl>
        <dt>수집 항목</dt><dd>필수: 이름, 아이디, 비밀번호(암호화 저장)<br>선택: 소속, 역할, 관심 분야, 경력, 취미, 목표, 인스타그램 아이디, 커피챗 카드 기록</dd>
        <dt>이용 목적</dt><dd>Link Demo Day 2026 현장 네트워킹(프로필 공개, 1:1 커피챗 기록, 모의투자)과 순위·럭키드로우 결과 발표</dd>
        <dt>공개 범위</dt><dd>프로필은 행사 참가자에게 공개돼요. 커피챗 기록은 커피챗한 두 사람에게만, 인스타그램은 교환을 서로 누른 사람에게만 보여요. 순위·당첨 시 이름과 소속이 대형 화면에 나올 수 있어요.</dd>
        <dt>보유 기간</dt><dd>${CONSENT_RETENTION}</dd>
      </dl>
      <p>동의를 거부할 수 있지만, 거부하면 서비스를 이용할 수 없어요.</p></details>
    <label class="check"><input type="checkbox" name="agree_privacy" value="1" required ${values.agree ? raw('checked') : ''}><span><b>[필수]</b> 개인정보 수집·이용에 동의해요</span></label>
    <label class="check"><input type="checkbox" name="agree_age" value="1" required ${values.agree ? raw('checked') : ''}><span><b>[필수]</b> 만 14세 이상이에요 <small>만 14세 미만은 보호자 동의가 필요해요. 운영진에게 문의해 주세요.</small></span></label>
  </div>`;
}

export function consentPage({ next = '', error = '' } = {}) {
  return html`<section class="auth"><p class="eyebrow">PRIVACY</p><h1>계속하기 전에<br>동의가 필요해요</h1>${errorBox(error)}
    <form method="post" action="/consent" class="stack" data-once>${consentBox()}
      <input type="hidden" name="next" value="${next}"><button class="btn primary block">동의하고 계속하기</button></form>
    <form method="post" action="/logout"><button class="btn ghost block">동의하지 않고 나가기</button></form></section>`;
}

export function signup(values = {}, error = '') {
  return html`<section class="auth">
    <p class="eyebrow">1 / 3 · 계정 만들기</p><h1>반가워요!<br>이름부터 알려 주세요</h1>${errorBox(error)}
    <form method="post" action="/signup" class="stack" data-once>
      ${field('이름', html`<input name="name" maxlength="20" autocomplete="name" required value="${values.name || ''}" placeholder="홍길동">`, '행사장에서 불릴 이름이에요')}
      ${field('아이디', html`<input name="username" maxlength="20" minlength="3" pattern="[A-Za-z0-9_.]{3,20}" autocapitalize="none" autocomplete="username" spellcheck="false" required value="${values.username || ''}" placeholder="영문·숫자 3~20자">`)}
      ${field('비밀번호', html`<input name="password" type="password" minlength="4" maxlength="64" autocomplete="new-password" required placeholder="4자 이상">`)}
      ${consentBox(values)}
      <input type="hidden" name="next" value="${values.next || ''}">
      <button class="btn primary block">동의하고 다음</button>
    </form>
    <p class="switch">이미 계정이 있나요? <a href="/login${values.next ? `?next=${encodeURIComponent(values.next)}` : ''}">로그인</a></p></section>`;
}

export function login(values = {}, error = '') {
  return html`<section class="auth"><p class="eyebrow">LOGIN</p><h1>다시 만나서 반가워요</h1>${errorBox(error)}
    <form method="post" action="/login" class="stack" data-once>
      ${field('아이디', html`<input name="username" maxlength="20" autocapitalize="none" autocomplete="username" spellcheck="false" required value="${values.username || ''}">`)}
      ${field('비밀번호', html`<input name="password" type="password" maxlength="64" autocomplete="current-password" required>`)}
      <input type="hidden" name="next" value="${values.next || ''}">
      <button class="btn primary block">로그인</button>
    </form>
    <p class="switch">처음이에요 · <a href="/signup${values.next ? `?next=${encodeURIComponent(values.next)}` : ''}">가입하기</a></p>
    <p class="fine">비밀번호를 잊었다면 운영진에게 이름을 알려 주세요. 임시 비밀번호를 드려요.</p></section>`;
}

function tagPicker(name, value, suggestions) {
  const chosen = new Set(tags(value).map(tagKey));
  return html`<div class="tag-picker" data-tag-picker>
    <input name="${name}" maxlength="240" value="${value || ''}" placeholder="쉼표로 구분 · 예) AI, 에듀테크">
    <div class="chips">${suggestions.map((t) => html`<button type="button" class="chip ${chosen.has(tagKey(t)) ? 'is-on' : ''}" data-tag="${t}">${t}</button>`)}</div></div>`;
}

export function profileForm(person, { onboarding = false, error = '', next = '' } = {}) {
  return html`<section class="formpage">
    ${onboarding ? html`<p class="eyebrow">2 / 3 · 프로필</p><h1>말 걸 거리를<br>조금만 남겨 주세요</h1>
      <p class="lead">전부 선택이에요. 한두 개만 채워도 공통점을 찾아 드려요.</p>`
    : html`<p class="eyebrow">MY PROFILE</p><h1>프로필 수정</h1>`}
    ${errorBox(error)}
    <form method="post" action="/me/edit" class="stack" data-once>
      ${onboarding ? html`<input type="hidden" name="onboarding" value="1">` : ''}<input type="hidden" name="next" value="${next}">
      ${onboarding ? '' : field('이름', html`<input name="name" maxlength="20" required value="${person.name}">`)}
      ${field('소속', html`<input name="affiliation" maxlength="40" value="${person.affiliation}" placeholder="학교 · 동아리 · 회사">`)}
      ${field('역할', html`<input name="role" maxlength="30" list="roles" value="${person.role}" placeholder="예) 개발, 디자인, 기획">
        <datalist id="roles">${ROLE_OPTIONS.map((r) => html`<option value="${r}">`)}</datalist>`)}
      ${field('요즘 하고 있는 것', html`<input name="field" maxlength="60" value="${person.field}" placeholder="예) 고등학생 대상 진로 앱 만드는 중">`)}
      ${field('관심 분야', tagPicker('interests', person.interests, TAG_SUGGESTIONS), '눌러서 고르거나 직접 입력해요')}
      ${field('경력 · 프로젝트 경험', html`<textarea name="career" rows="3" maxlength="400" placeholder="예) 교내 해커톤 대상, 쇼핑몰 운영 1년">${person.career}</textarea>`)}
      ${field('취미 · 요즘 빠진 것', html`<input name="hobbies" maxlength="80" value="${person.hobbies}" placeholder="예) 러닝, 필름카메라, 보드게임">`)}
      ${field('앞으로 도전하고 싶은 것', html`<input name="goal" maxlength="80" value="${person.goal}" placeholder="예) 내 서비스로 첫 매출 내기">`)}
      ${field('인스타그램 (선택)', html`<div class="prefixed"><span>@</span><input name="instagram" maxlength="30" value="${person.instagram || ''}" autocapitalize="none" spellcheck="false" placeholder="instagram_id"></div>`, '커피챗 후 ‘인스타 교환하기’를 서로 누른 사람에게만 보여요')}
      <p class="fine">인스타그램을 뺀 내용은 행사 참가자들에게 보여요.</p>
      <div class="row-actions">${onboarding ? html`<button class="btn ghost" name="skip" value="1" formnovalidate>건너뛰기</button>` : html`<a class="btn ghost" href="${next || '/me'}">취소</a>`}
      <button class="btn primary">${onboarding ? '다음' : '저장'}</button></div>
    </form></section>`;
}

export function teamChoice() {
  return html`<section class="formpage"><p class="eyebrow">3 / 3 · 프로젝트 팀</p><h1>프로젝트 팀이 있나요?</h1>
    <p class="lead">모의투자는 팀(프로젝트) 단위예요. 팀원 중 한 명이 프로젝트를 등록하고, 나머지는 초대 링크로 합류해요.</p>
    <div class="choice">
      <a class="choice-item" href="/projects/new"><b>우리 팀 프로젝트 등록하기</b><span>처음 등록하는 사람이라면 여기로. 등록 후 팀원 초대 링크가 생겨요.</span></a>
      <div class="choice-item is-static"><b>팀원이 이미 등록했어요</b><span>팀원에게 <em>초대 링크</em>를 받아 열면 바로 합류돼요. 팀원 화면의 ‘나 → 팀원 초대’에 있어요.</span></div>
      <a class="choice-item" href="/projects"><b>팀 없이 참여할게요</b><span>투자와 커피챗 모두 그대로 할 수 있어요.</span></a>
    </div></section>`;
}

// ---------- 프로젝트 ----------
function thumb(project, size = '') {
  return project.image_v
    ? html`<img class="thumb ${size}" src="/img/p/${project.id}?v=${project.image_v}" alt="" loading="lazy">`
    : html`<span class="thumb mono h${hue(project.name)} ${size}" aria-hidden="true">${initials(project.name)}</span>`;
}

export function projectForm(project = {}, { error = '', isNew = true } = {}) {
  return html`<section class="formpage"><p class="eyebrow">${isNew ? 'NEW PROJECT' : 'EDIT PROJECT'}</p>
    <h1>${isNew ? '30초 엘리베이터 피치를\n적어 볼까요' : '프로젝트 수정'}</h1>${errorBox(error)}
    <form method="post" action="${isNew ? '/projects/new' : `/projects/${project.id}/edit`}" class="stack" enctype="multipart/form-data" data-once>
      ${field('프로젝트 이름', html`<input name="name" maxlength="30" required value="${project.name || ''}" placeholder="서비스 · 아이템 이름">`)}
      ${field('팀 · 동아리 이름', html`<input name="team" maxlength="30" value="${project.team || ''}" placeholder="없으면 비워 두세요">`)}
      ${field('한 줄 피치', html`<input name="pitch" maxlength="70" required value="${project.pitch || ''}" placeholder="누구의 어떤 문제를 어떻게 푸나요?">`, '목록에 크게 보이는 문장이에요 · 70자')}
      ${field('자세한 소개', html`<textarea name="description" rows="6" maxlength="1500" placeholder="문제, 해결 방법, 지금까지 한 것, 앞으로 할 것">${project.description || ''}</textarea>`)}
      ${field('분야', tagPicker('tags', project.tags || '', PROJECT_TAGS))}
      ${field('대표 이미지 (선택)', html`<input type="file" name="image_file" accept="image/*" data-image-input>
        <input type="hidden" name="image" data-image-data><img class="image-preview" data-image-preview alt="" hidden>`,
        project.image_v ? '새 이미지를 고르면 바뀌어요' : '서비스 화면, 시제품 사진 등')}
      ${field('소개 자료 링크 (선택)', html`<input name="link" type="url" maxlength="300" value="${project.link || ''}" placeholder="https:// 발표자료, 데모, 인스타그램 등">`)}
      <div class="row-actions"><a class="btn ghost" href="${isNew ? '/me' : `/projects/${project.id}`}">취소</a><button class="btn primary">${isNew ? '등록하기' : '저장'}</button></div>
    </form></section>`;
}

function seededOrder(rows, seed) {
  const score = (id) => Math.sin(id * 9301 + seed * 49297) * 233280 % 1;
  return [...rows].sort((a, b) => score(a.id) - score(b.id));
}

function walletBar(event, me) {
  return html`<div class="wallet"><div><span>내 투자 가능</span><b data-live="available">${won(available(event, me))}</b></div>
    <a href="/me#team">내역</a></div>`;
}

export function projectsList({ event, me, projects }) {
  const mine = projects.find((p) => p.id === me.project_id);
  const others = seededOrder(projects.filter((p) => p.id !== me.project_id), me.id);
  const card = (p, isMine = false) => html`<li><a class="project-row" href="/projects/${p.id}" data-search="${`${p.name} ${p.team} ${p.pitch} ${p.tags}`.toLowerCase()}">
    ${thumb(p)}<div class="project-text"><p class="meta">${p.team || '개인 팀'}${isMine ? html` · <em>우리 팀</em>` : ''}</p>
    <h3>${p.name}</h3><p class="pitch">${p.pitch}</p>
    ${event.visible && event.phase !== 'setup' ? html`<p class="received">받은 투자 <b data-live="received-${p.id}">${won(p.received)}</b></p>` : ''}</div></a></li>`;
  return html`${walletBar(event, me)}
    <div class="section-head"><div><p class="eyebrow">INVESTMENT</p><h1>프로젝트 ${projects.length}</h1></div>
      ${me.project_id ? '' : html`<a class="btn small" href="/projects/new">+ 등록</a>`}</div>
    ${event.phase === 'setup' ? html`<p class="notice">아직 투자 전이에요. 미리 둘러보고 투자할 팀을 골라 두세요.</p>` : ''}
    <input class="search" type="search" placeholder="이름, 분야, 키워드로 찾기" data-filter=".project-list li" aria-label="프로젝트 검색">
    <ul class="project-list" data-paged="10">${mine ? card(mine, true) : ''}${others.map((p) => card(p))}</ul>
    <p class="empty" data-empty hidden>찾는 프로젝트가 없어요</p>
    ${projects.length ? '' : html`<p class="empty">아직 등록된 프로젝트가 없어요. 첫 번째로 등록해 보세요!</p>`}`;
}

export function projectDetail({ event, me, project, ticket, done }) {
  const isMine = me.project_id === project.id;
  const canInvest = event.open && !isMine;
  const left = available(event, me);
  const leftMan = Math.floor(left / 10000);
  const budgetMan = Math.floor(event.budget / 10000);
  const quick = [...new Set([Math.round(budgetMan * 0.05), Math.round(budgetMan * 0.1), Math.round(budgetMan * 0.25)])].filter((v) => v > 0);
  let investBox = '';
  if (canInvest && leftMan > 0) {
    investBox = html`<form class="invest" method="post" action="/projects/${project.id}/invest" data-once data-invest>
      <input type="hidden" name="ticket" value="${ticket}">
      <div class="invest-head"><span>투자 금액</span><span>가능 <b data-live="available">${won(left)}</b></span></div>
      <div class="amount"><input name="man" type="number" inputmode="numeric" min="1" max="${leftMan}" step="1" required placeholder="0" aria-label="투자 금액(만원)"><span>만원</span></div>
      <div class="chips">${quick.map((v) => html`<button type="button" class="chip" data-add="${v}">+${won(v * 10000).replace('원', '')}</button>`)}
        <button type="button" class="chip" data-set="${leftMan}">전액</button><button type="button" class="chip" data-set="">지우기</button></div>
      <button class="btn primary block" data-invest-label="${project.name}에 투자하기">${project.name}에 투자하기</button></form>`;
  } else if (canInvest) {
    investBox = html`<p class="notice">내 투자금을 모두 썼어요.</p>`;
  } else if (isMine) {
    investBox = html`<p class="notice">우리 팀 프로젝트라 투자할 수 없어요. <a href="/projects/${project.id}/edit">소개 수정</a></p>`;
  } else if (event.phase === 'setup') {
    investBox = html`<p class="notice">투자가 열리면 이 화면에서 바로 투자할 수 있어요.</p>`;
  } else {
    investBox = html`<p class="notice">투자가 마감됐어요.</p>`;
  }
  const myKeys = new Set([...tags(me.interests), ...tags(me.field)].map(tagKey));
  return html`${done ? html`<div class="done" role="status"><b>${won(done)} 투자 완료</b><span>이제 이 팀에게 직접 말을 걸어 보세요. 왜 투자했는지 얘기해 주면 좋아해요.</span></div>` : ''}
    <article class="project">
      ${project.image_v ? html`<img class="cover" src="/img/p/${project.id}?v=${project.image_v}" alt="${project.name} 대표 이미지">` : ''}
      <p class="meta">${project.team || '개인 팀'}</p><h1>${project.name}</h1>
      <p class="pitch big">${project.pitch}</p>
      ${tags(project.tags).length ? html`<div class="chips">${tags(project.tags).map((t) => html`<span class="chip is-static ${myKeys.has(tagKey(t)) ? 'is-match' : ''}">${t}</span>`)}</div>` : ''}
      ${event.visible && event.phase !== 'setup' ? html`<p class="received">지금까지 받은 투자 <b data-live="received-${project.id}">${won(project.received)}</b></p>` : ''}
      ${investBox}
      ${project.description ? html`<h2>소개</h2><p class="prose">${project.description}</p>` : ''}
      ${project.link ? html`<a class="link-out" href="${project.link}" target="_blank" rel="noopener noreferrer">소개 자료 보기 ↗</a>` : ''}
      <h2>팀원 ${project.members.length}</h2>
      <ul class="people-mini">${project.members.map((m) => html`<li><a href="/people/${m.id}"><span class="avatar h${hue(m.name)}">${initials(m.name)}</span>
        <span><b>${m.name}</b><small>${[m.role, m.affiliation].filter(Boolean).join(' · ') || '프로필 미작성'}</small></span></a></li>`)}</ul>
    </article>`;
}

export function joinPage({ project, me, error }) {
  const already = me.project_id === project.id;
  return html`<section class="formpage"><p class="eyebrow">TEAM INVITE</p><h1>${project.name}<br>팀에 합류할까요?</h1>
    <p class="lead">${project.pitch}</p>${errorBox(error)}
    ${already ? html`<p class="notice">이미 이 팀의 팀원이에요. <a href="/projects/${project.id}">프로젝트 보기</a></p>`
    : html`<form method="post" action="/join/${project.invite}" data-once>
      ${me.project_id ? html`<p class="notice">지금 다른 팀에 속해 있어요. 합류하면 그 팀에서 나오게 돼요.</p>` : ''}
      <button class="btn primary block">팀원으로 합류하기</button></form>`}</section>`;
}

// ---------- 인스타 교환 ----------
const instaLink = (handle) => html`<a class="insta" href="https://www.instagram.com/${handle}/" target="_blank" rel="noopener noreferrer">@${handle}</a>`;

// state: none | sent | received | done (data.instaState)
export function instaBox({ me, other, state }) {
  const back = `/talk?with=${other.id}`;
  let body;
  if (state === 'done') {
    body = other.instagram ? html`<p class="insta-done"><span class="insta-mark">인스타 교환 완료</span>${instaLink(other.instagram)}</p>`
      : html`<p><span class="insta-mark">인스타 교환 완료</span> ${other.name}님이 아직 인스타 아이디를 등록하지 않았어요.</p>`;
  } else if (!me.instagram) {
    body = html`<p>내 인스타 아이디를 먼저 등록하면 교환할 수 있어요.</p><a class="btn ghost block" href="/me/edit?next=${encodeURIComponent(back)}">내 인스타 등록하기</a>`;
  } else if (state === 'sent') {
    body = html`<p><b>요청을 보냈어요.</b> ${other.name}님 폰에서도 ‘인스타 교환하기’를 누르면 서로의 인스타가 보여요.</p>
      <form method="post" action="/insta/${other.id}/cancel" data-once><button class="text-btn">요청 취소</button></form>`;
  } else {
    body = html`${state === 'received' ? html`<p><b>${other.name}님이 인스타 교환을 원해요.</b></p>` : html`<p>커피챗이 즐거웠다면 인스타를 교환해 보세요. 서로 눌러야 보여요.</p>`}
      <form method="post" action="/insta/${other.id}" data-once><button class="btn primary block">${state === 'received' ? '교환 수락하기' : '인스타 교환하기'}</button></form>`;
  }
  return html`<section class="insta-box" id="insta"><h2>인스타 교환</h2>${body}</section>`;
}

// ---------- 사람들 ----------
function commonGround(me, other) {
  const mine = new Map([...tags(me.interests), ...tags(me.field)].map((t) => [tagKey(t), t]));
  const shared = [...tags(other.interests), ...tags(other.field)].filter((t) => mine.has(tagKey(t)));
  const extra = [];
  if (me.affiliation && other.affiliation && tagKey(me.affiliation) === tagKey(other.affiliation)) extra.push(`같은 소속 · ${other.affiliation}`);
  if (me.role && other.role && tagKey(me.role) === tagKey(other.role)) extra.push(`같은 역할 · ${other.role}`);
  return { shared: [...new Map(shared.map((t) => [tagKey(t), t])).values()], extra };
}

export function peopleList({ me, people, projectNames, counts = {}, talked = new Set(), progress = new Map(), insta = new Map() }) {
  const rows = people.filter((p) => p.id !== me.id).map((p) => {
    const ground = commonGround(me, p);
    return { p, ground, score: ground.shared.length * 2 + ground.extra.length };
  }).sort((a, b) => b.score - a.score || b.p.id - a.p.id);
  const hasProfile = Boolean(me.interests || me.field || me.affiliation);
  return html`<div class="section-head"><div><p class="eyebrow">PEOPLE</p><h1>사람들 ${rows.length}</h1></div>
      <p class="head-note">내가 커피챗한 사람 <b>${talked.size}명</b>${me.lucky_no ? html`<br>럭키드로우 <b>No.${me.lucky_no}</b>` : ''}</p></div>
    <p class="notice">프로필을 열고 <b>커피챗 카드</b>로 1:1 커피챗을 시작해 보세요. <b>같은 질문</b>을 두 사람이 서로 기록한 게 <b>${TALK_MIN_Q}개 이상</b>이면 커피챗 1명으로 인정돼요.</p>
    ${hasProfile ? '' : html`<p class="notice">프로필에 관심 분야를 남기면 나와 겹치는 사람이 위로 올라와요. <a href="/me/edit">프로필 채우기</a></p>`}
    <div class="filter-bar"><input class="search" type="search" placeholder="이름, 소속, 관심사로 찾기" data-filter=".people-list li" aria-label="사람 검색">
    <label class="toggle"><input type="checkbox" data-common-only> 공통점 있는 사람만</label></div>
    <ul class="people-list" data-paged="15">${rows.map(({ p, ground, score }) => {
      const chips = tags(p.interests).slice(0, 4);
      const shared = new Set(ground.shared.map(tagKey));
      return html`<li data-common="${score > 0 ? 1 : 0}"><a class="person-row" href="/people/${p.id}" data-search="${`${p.name} ${p.affiliation} ${p.role} ${p.field} ${p.interests} ${p.hobbies} ${projectNames[p.project_id] || ''}`.toLowerCase()}">
        <span class="avatar h${hue(p.name)}">${initials(p.name)}</span>
        <div class="person-text"><h3>${p.name}${score > 0 ? html`<em class="match">공통 ${ground.shared.length + ground.extra.length}</em>` : ''}${talked.has(p.id) ? html`<em class="met">커피챗함</em>` : progress.has(p.id) ? html`<em class="met is-partial">커피챗 중 ${progress.get(p.id)}/${TALK_MIN_Q}</em>` : ''}${insta.has(p.id) ? html`<em class="insta-mark">인스타</em>` : ''}</h3>
          <p class="meta">${[p.affiliation, p.role].filter(Boolean).join(' · ') || '프로필 준비 중'}${projectNames[p.project_id] ? html` · <b>${projectNames[p.project_id]}</b>` : ''}</p>
          ${talkBadge(counts[p.id])}${insta.get(p.id) ? html`<span class="insta">@${insta.get(p.id)}</span>` : ''}
          ${chips.length ? html`<div class="chips small">${chips.map((t) => html`<span class="chip is-static ${shared.has(tagKey(t)) ? 'is-match' : ''}">${t}</span>`)}</div>` : ''}
        </div></a></li>`;
    })}</ul><p class="empty" data-empty hidden>조건에 맞는 사람이 없어요</p>`;
}

export function personDetail({ me, person, project, count = 0, notesWith = 0, insta = 'none' }) {
  const isMe = me.id === person.id;
  const ground = commonGround(me, person);
  const shared = new Set(ground.shared.map(tagKey));
  const block = (title, text) => (text ? html`<section class="facet"><h2>${title}</h2><p class="prose">${text}</p></section>` : '');
  return html`<article class="person">
    <div class="person-head"><span class="avatar big h${hue(person.name)}">${initials(person.name)}</span>
      <div><h1>${person.name}</h1><p class="meta">${[person.affiliation, person.role].filter(Boolean).join(' · ') || '프로필 준비 중'}</p>${talkBadge(count)}
        ${insta === 'done' && person.instagram ? html`<p class="insta-done"><span class="insta-mark">인스타 교환</span>${instaLink(person.instagram)}</p>` : ''}</div></div>
    ${insta === 'received' ? html`<p class="notice"><b>${person.name}님이 인스타 교환을 원해요.</b> <a href="/talk?with=${person.id}#insta">커피챗 카드에서 수락하기</a></p>` : ''}
    ${!isMe && (ground.shared.length || ground.extra.length) ? html`<section class="common"><h2>우리의 공통점</h2>
      <div class="chips">${ground.shared.map((t) => html`<span class="chip is-static is-match">${t}</span>`)}${ground.extra.map((t) => html`<span class="chip is-static">${t}</span>`)}</div>
      <p>이 얘기로 시작해 보세요.</p></section>` : ''}
    ${project ? html`<a class="project-link" href="/projects/${project.id}">${thumb(project, 'sm')}<span><small>참여 프로젝트</small><b>${project.name}</b><em>${project.pitch}</em></span></a>` : ''}
    ${block('요즘 하고 있는 것', person.field)}
    ${tags(person.interests).length ? html`<section class="facet"><h2>관심 분야</h2><div class="chips">${tags(person.interests).map((t) => html`<span class="chip is-static ${!isMe && shared.has(tagKey(t)) ? 'is-match' : ''}">${t}</span>`)}</div></section>` : ''}
    ${block('경력 · 프로젝트 경험', person.career)}${block('취미 · 요즘 빠진 것', person.hobbies)}${block('앞으로 도전하고 싶은 것', person.goal)}
    ${isMe ? html`<a class="btn ghost block" href="/me/edit">프로필 수정</a>`
    : html`<a class="btn primary block sticky-cta" href="/talk?with=${person.id}">${notesWith ? `${person.name}님과 커피챗 이어가기 · 기록 ${notesWith}` : `${person.name}님과 1:1 커피챗 카드 열기`}</a>`}
  </article>`;
}

// ---------- 1:1 커피챗 카드 ----------
// 내 폰에서는 항상 '내 차례': 내가 질문하고 상대의 답을 한 줄로 기록한다. 상대 폰에서는 상대가 내 답을 기록한다.
export function talk({ me, other, start = 0, notes = [], insta = 'none', closed = false, partners = 0 }) {
  const ground = commonGround(me, other);
  const deck = questionOrder(me.id, other.id); // 두 사람마다 섞인 순서(누가 열어도 같음)
  const total = deck.length;
  const mine = new Map(notes.filter((n) => n.author_id === me.id).map((n) => [n.qid, n.answer]));
  const theirs = new Map(notes.filter((n) => n.author_id === other.id).map((n) => [n.qid, n.answer]));
  // 같은 질문을 두 사람이 서로 기록해야 1개로 인정
  const pairQ = [...mine.keys()].filter((id) => theirs.has(id)).length;
  const myTurn = deck.map((q, i) => ({ q, i })).filter(({ q }) => theirs.has(q.id) && !mine.has(q.id));
  const waiting = [...mine.keys()].filter((id) => !theirs.has(id)).length;
  const link = (i) => `/talk?with=${other.id}&q=${(i + total) % total}`;
  const status = (id) => (mine.has(id) && theirs.has(id) ? html`<span class="q-state is-done">✓ 인정</span>`
    : theirs.has(id) ? html`<span class="q-state is-mine">${other.name}님은 기록함 · 나도 기록하면 인정</span>`
    : mine.has(id) ? html`<span class="q-state">${other.name}님 폰 기록 대기</span>` : '');
  const history = deck.filter((q) => mine.has(q.id) || theirs.has(q.id));
  return html`<section class="talk" data-deck data-start="${start}">
    <div class="talk-head"><p class="eyebrow">1:1 COFFEE CHAT</p><h1>${other.name}님과 커피챗</h1>
    ${ground.shared.length || ground.extra.length ? html`<div class="chips">${ground.shared.map((t) => html`<span class="chip is-static is-match">${t}</span>`)}${ground.extra.map((t) => html`<span class="chip is-static">${t}</span>`)}</div>` : ''}</div>
    ${closed ? html`<p class="notice">결과 발표가 시작되어 커피챗 기록이 마감됐어요. 지금까지의 기록과 인스타 교환은 그대로 볼 수 있어요.</p>`
    : html`<p class="turn"><b>내 차례</b><span>질문하고 ${other.name}님의 답을 한 줄로 적어요. ${other.name}님 폰에서는 내 답을 적어요.</span></p>`}
    <div class="pair-q ${pairQ >= TALK_MIN_Q ? 'is-done' : ''}">${pairQ >= TALK_MIN_Q
      ? html`<b>✓ 커피챗 인정</b><span>${other.name}님과 질문 ${pairQ}개를 나눴어요</span>`
      : html`<b>인정된 질문 ${pairQ}/${TALK_MIN_Q}</b><span><b>같은 질문</b>을 두 사람이 <b>각자 폰에서 서로</b> 기록해야 1개로 인정돼요. ${TALK_MIN_Q}개가 되면 커피챗 1명!</span>`}
      ${!closed && myTurn.length ? html`<p class="pair-todo"><b>${other.name}님이 먼저 기록한 질문 ${myTurn.length}개</b> · 나도 기록하면 바로 인정돼요
        <span class="chips">${myTurn.map(({ q, i }) => html`<a class="chip" href="${link(i)}">${i + 1}번</a>`)}</span></p>` : ''}
      ${!closed && waiting ? html`<p class="pair-todo is-wait">내가 기록한 질문 ${waiting}개는 ${other.name}님 폰에서도 같은 질문에 내 답을 기록해야 인정돼요.</p>` : ''}</div>
    ${!closed && !me.lucky_no ? html`<p class="lucky-hint">커피챗한 사람 <b>${partners}/${LUCKY_MIN}명</b> · ${LUCKY_MIN}명이 되면 럭키드로우 번호가 생겨요</p>` : ''}
    <div class="progress" aria-label="기록한 질문 ${mine.size}/${total}"><span style="--p:${(mine.size / total * 100).toFixed(1)}%"></span><small>기록 ${mine.size} / ${total}</small></div>
    <div class="deck">${deck.map((q, i) => html`<figure class="qcard c-${q.cat}" data-card="${i}" ${i === start ? '' : raw('hidden')}>
      <figcaption><span>${CATEGORY[q.cat] || q.cat}</span><span>${i + 1} / ${total}</span></figcaption>${status(q.id)}
      <blockquote>${q.q}</blockquote>${q.follow ? html`<p class="follow"><b>꼬리 질문</b>${q.follow}</p>` : ''}
      <form class="note" method="post" action="/talk/${other.id}" data-once>
        <input type="hidden" name="qid" value="${q.id}"><input type="hidden" name="q" value="${i}">
        <input name="answer" maxlength="40" required autocomplete="off" value="${mine.get(q.id) || ''}" placeholder="${other.name}님의 답 한 줄 (40자)" aria-label="${other.name}님의 답" ${closed ? raw('disabled') : ''}>
        <button class="btn small" ${closed ? raw('disabled') : ''}>${mine.has(q.id) ? '수정' : '기록'}</button></form></figure>`)}</div>
    <div class="deck-controls">
      <a class="btn ghost" href="${link(start - 1)}" data-deck-prev aria-label="이전 질문">←</a>
      <a class="btn ghost grow" href="${link(Math.floor(Math.random() * total))}" data-deck-random>랜덤</a>
      <a class="btn primary" href="${link(start + 1)}" data-deck-next aria-label="다음 질문">→</a></div>
    <button type="button" class="btn ghost block" data-deck-show>질문만 크게 보여주기</button>
    ${instaBox({ me, other, state: insta })}
    <h2>우리의 커피챗 기록</h2>
    ${history.length ? html`<ul class="talk-log">${history.map((q) => html`<li><p class="log-q">${q.q}</p>${status(q.id)}
      ${mine.has(q.id) ? html`<p><b>${other.name}</b><span>${mine.get(q.id)}</span></p>` : ''}
      ${theirs.has(q.id) ? html`<p><b>나</b><span>${theirs.get(q.id)}</span></p>` : ''}</li>`)}</ul>`
    : html`<p class="empty small">첫 답을 기록해 보세요. 기록은 두 사람에게만 보여요.</p>`}
  </section>`;
}

// ---------- 순위 ----------
function talkBoard(talkers, event) {
  if (event.phase === 'ended' && event.talk_reveal < 4) {
    return html`<h2>커피챗 순위</h2><div class="blind"><b>발표를 기다려 주세요</b><span>커피챗 TOP 10은 무대 화면에서 공개돼요.</span></div>`;
  }
  if (!talkers.length) return html`<h2>커피챗 순위</h2><p class="empty small">아직 커피챗 기록이 없어요. 사람들 탭에서 커피챗 카드를 열어 보세요.</p>`;
  return html`<h2>커피챗 순위 <small class="sub">커피챗한 사람 수</small></h2><ol class="board">${talkers.map((t) => html`<li><a href="/people/${t.id}">
    <span class="rank">${t.rank}</span><span class="board-name"><b>${t.name}</b><small>${t.affiliation || ''}</small></span><span class="board-amount">${t.count}명</span></a></li>`)}</ol>
    <p class="fine">동점이면 기록한 답이 많은 사람, 그다음 그 인원을 먼저 달성한 사람이 앞서요.</p>`;
}

export function ranking({ event, data, talkers = [] }) {
  return html`${investBoard({ event, data })}${talkBoard(talkers, event)}`;
}

function investBoard({ event, data }) {
  const head = html`<div class="section-head"><div><p class="eyebrow">LIVE BOARD</p><h1>투자 현황</h1></div></div>
    <div class="stats"><div><span>총 투자</span><b>${won(data.stats.total)}</b></div><div><span>투자 횟수</span><b>${data.stats.trades}회</b></div><div><span>프로젝트</span><b>${data.stats.projects}</b></div></div>`;
  if (event.phase === 'setup') return html`${head}<p class="empty">투자가 시작되면 실시간 순위가 여기에 보여요.</p>`;
  if (event.phase === 'ended' && event.reveal < 4) {
    return html`${head}<div class="blind"><b>결과 발표 중</b><span>무대 화면을 봐 주세요!</span></div>`;
  }
  if (!event.visible && event.phase !== 'ended') {
    return html`${head}<div class="blind"><b>지금은 블라인드 구간</b><span>순위는 결과 발표 때 공개돼요. 끝까지 투자해 보세요.</span>
      ${event.closes_at && event.open ? html`<span class="big-count" data-countdown="${event.closes_at}"></span>` : ''}</div>`;
  }
  const max = Math.max(1, ...data.projects.map((p) => p.received));
  return html`${head}${event.phase === 'ended' ? html`<p class="notice">최종 결과예요. 모두 수고했어요!</p>` : ''}
    <ol class="board">${data.projects.map((p) => html`<li class="${p.rank <= 3 ? `is-top r${p.rank}` : ''}"><a href="/projects/${p.id}">
      <span class="rank">${p.rank}</span><span class="board-name"><b>${p.name}</b><small>${p.team || '개인 팀'}</small></span>
      <span class="board-amount" data-live="received-${p.id}">${won(p.received)}</span>
      <span class="bar" style="--w:${(p.received / max * 100).toFixed(1)}%"></span></a></li>`)}</ol>`;
}

// ---------- 나 ----------
export function mePage({ event, me, project, sent, received, origin, partners = [], insta = new Map() }) {
  const wallet = html`<section class="team" id="wallet"><p class="eyebrow">MY WALLET</p><h2>내 투자</h2>
    <div class="stats"><div><span>투자 가능</span><b data-live="available">${won(available(event, me))}</b></div><div><span>보낸 투자</span><b>${won(me.sent)}</b></div></div>
    <p class="fine">모든 참가자가 자기 지갑으로 투자해요. 내 팀 프로젝트에는 투자할 수 없어요.</p>
    ${sent.length ? html`<ul class="ledger">${sent.map((t) => html`<li><span><b>${t.name}</b><small>${ago(t.created_at)}</small></span><b>−${won(t.amount)}</b></li>`)}</ul>` : html`<p class="empty small">아직 투자하지 않았어요</p>`}</section>`;
  const team = project ? html`<section class="team" id="team"><div class="team-head"><div><p class="eyebrow">MY TEAM</p><h2>${project.name}</h2></div>
      <a class="btn small ghost" href="/projects/${project.id}/edit">수정</a></div>
      <div class="stats"><div><span>받은 투자</span><b data-live="received-${project.id}">${event.visible || event.reveal >= 4 ? won(project.received) : '블라인드'}</b></div></div>
      <div class="invite"><h3>팀원 초대</h3><p>이 링크를 팀원에게 보내면 바로 합류돼요. 팀원은 우리 팀 프로젝트에 투자할 수 없어요.</p>
        <div class="copy"><input readonly value="${origin}/join/${project.invite}" aria-label="초대 링크" data-copy-source>
        <button type="button" class="btn small" data-copy>복사</button></div></div>
      <h3>팀원 ${project.members.length}</h3>
      <ul class="people-mini">${project.members.map((m) => html`<li><a href="/people/${m.id}"><span class="avatar h${hue(m.name)}">${initials(m.name)}</span><span><b>${m.name}${m.id === me.id ? ' (나)' : ''}</b><small>${m.role || ''}</small></span></a>
        ${m.id !== me.id ? html`<form method="post" action="/team/remove" data-confirm="${m.name}님을 팀에서 내보낼까요?"><input type="hidden" name="person" value="${m.id}"><button class="text-btn">내보내기</button></form>` : ''}</li>`)}</ul>
      <h3>받은 투자</h3>${received.length ? html`<ul class="ledger">${received.map((t) => html`<li><span><b>${t.name}</b><small>${t.count}회</small></span><b>+${won(t.total)}</b></li>`)}</ul>` : html`<p class="empty small">아직 없어요</p>`}
      <form method="post" action="/team/leave" data-confirm="정말 팀에서 나갈까요? 다시 합류하려면 초대 링크가 필요해요."><button class="text-btn danger">팀에서 나가기</button></form>
    </section>`
    : html`<section class="team" id="team"><p class="eyebrow">MY TEAM</p><h2>아직 팀이 없어요</h2>
      <p>팀원에게 초대 링크를 받아 열거나, 우리 팀 프로젝트를 직접 등록하세요.</p><a class="btn primary block" href="/projects/new">프로젝트 등록하기</a></section>`;
  return html`<section class="me-card"><span class="avatar big h${hue(me.name)}">${initials(me.name)}</span>
    <div><h1>${me.name}</h1><p class="meta">@${me.username}</p>${me.affiliation ? html`<p class="meta">${me.affiliation}</p>` : ''}</div>
    <a class="btn small ghost" href="/me/edit">프로필 수정</a></section>
    <a class="row-link" href="/people/${me.id}">다른 사람에게 보이는 내 프로필 →</a>
    <section class="team"><p class="eyebrow">MY NETWORK</p><h2>커피챗한 사람 ${partners.filter((p) => p.q >= TALK_MIN_Q).length}명</h2>
      <p class="fine">같은 질문을 서로 기록한 게 ${TALK_MIN_Q}개 이상인 사람만 커피챗 1명으로 인정돼요. 상대 폰에서도 같은 질문에 내 답을 기록해야 해요.</p>
      ${me.lucky_no ? html`<div class="lucky-ticket"><span>LUCKY DRAW</span><b>No.${me.lucky_no}</b><small>결과 발표 때 추첨해요</small></div>`
      : html`<p class="lucky-hint">${LUCKY_MIN}명과 커피챗하면 럭키드로우 번호가 생겨요 · 지금 <b>${partners.filter((p) => p.q >= TALK_MIN_Q).length}/${LUCKY_MIN}명</b></p>`}
      ${insta.size ? html`<p class="insta-hint">보라색 <b>@아이디</b>를 누르면 그 사람의 인스타그램으로 이동해요.</p>` : ''}
      ${partners.length ? html`<ul class="people-mini">${partners.map((p) => html`<li class="${insta.has(p.id) ? 'has-insta' : ''}"><a href="/talk?with=${p.id}"><span class="avatar h${hue(p.name)}">${initials(p.name)}</span>
        <span><b>${p.name}${insta.has(p.id) ? html` <em class="insta-mark">인스타</em>` : ''}</b><small>${p.affiliation || ''}${p.q < TALK_MIN_Q ? html` · <i class="partial">인정 질문 ${p.q}/${TALK_MIN_Q} 진행 중</i>` : ''}</small></span></a>
        ${insta.get(p.id) ? instaLink(insta.get(p.id)) : ''}</li>`)}</ul>`
      : html`<p>사람들 탭에서 프로필을 열고 1:1 커피챗 카드로 첫 커피챗을 시작해 보세요.</p><a class="btn ghost block" href="/people">사람들 보기</a>`}</section>
    ${wallet}${team}
    <form method="post" action="/logout"><button class="btn ghost block">로그아웃</button></form>`;
}

export function message(title, text, link = '/') {
  return html`<section class="formpage"><h1>${title}</h1><p class="lead">${text}</p><a class="btn primary" href="${link}">돌아가기</a></section>`;
}
