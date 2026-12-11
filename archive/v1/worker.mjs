import { PROMPT } from './prompt.mjs';

const adminActions = new Set(['/start', '/finish', '/restart', '/reset-club', '/update-rate']);
const quotaErrors = new Set(['insufficient_quota', 'billing_hard_limit_reached']);
const fallbackNotice = '<p role="status">OpenAI API 크레딧 한도에 도달해 신규 수익률을 50~200% 사이에서 무작위로 배정하고 있습니다.</p>';
const encoder = new TextEncoder();
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => entities[ch]);
const money = (value) => `${value.toLocaleString('ko-KR')}원`;
const card = (title, content) => `<section><h2>${title}</h2>${content}</section>`;
const form = (action, fields, label) => `<form method="post" action="/${action}">${fields}<button>${label}</button></form>`;
const hidden = (name, value) => `<input type="hidden" name="${name}" value="${esc(value)}">`;
const logo = '<img class="link-logo" src="/link-logo.png" alt="" width="496" height="456">';
const login = () => form('login', '<label>입장 코드<input name="code" type="password" required></label>', '입장하기');

function page(body, state = '', status = 200) {
  const watch = state ? `<script>
    async function updateState() {
      if (!document.hidden) {
        try {
          const response = await fetch('/state');
          if (response.ok && await response.text() !== document.body.dataset.state) location.replace('/');
        } catch {}
      }
      setTimeout(updateState, 25000 + Math.random() * 10000);
    }
    setTimeout(updateState, Math.random() * 10000);
    </script>` : '';
  return new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>링크 | 동아리 모의투자</title><link rel="stylesheet" href="/style.css"></head>
    <body data-state="${esc(state)}"><header>${logo}<b>LINK</b><span>동아리 모의투자</span>
    <button class="refresh" type="button" onclick="location.reload()">새로고침</button></header>
    <main>${body}</main>${watch}</body></html>`, {
    status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function redirect(path = '/', token) {
  const headers = new Headers({ Location: path, 'Cache-Control': 'no-store' });
  if (token !== undefined) {
    const expiry = token ? '' : '; Max-Age=0';
    headers.set('Set-Cookie', `session=${token}; Path=/; Secure; HttpOnly; SameSite=Strict${expiry}`);
  }
  return new Response(null, { status: 303, headers });
}

function welcome(budget) {
  return `<section class="welcome"><h1>${logo}<span>LINK Demo Day</span></h1>
    <p class="welcome-subtitle">동아리 모의투자</p><details class="welcome-guide"><summary>행사 안내문</summary>
    <ol><li>처음 참가하는 팀은 동아리 이름과 프로젝트 소개를 입력하고 입장 코드를 정하세요.</li>
    <li>팀마다 초기 투자금 ${money(budget)}이 주어집니다. 투자할 동아리와 금액을 선택하세요.</li>
    <li>행사가 끝나면 남은 잔액, 보낸 투자 원금, 투자 순이익을 더해 최종 순위를 정합니다.</li></ol></details>
    <a class="welcome-start" href="/login">모의투자 시작하기</a></section>`;
}

function introduction(round, name = '', draft = '', signup = true) {
  const account = signup ? `<label>동아리 이름<input name="name" maxlength="80" value="${esc(name)}" required></label>
    <label>입장 코드 (직접 정하는 코드)<input type="password" maxlength="80" name="code" autocomplete="new-password" required></label>` : '';
  return card(signup ? '동아리 회원가입' : '첫 입장', form(signup ? 'signup' : 'introduce',
    hidden('round', round) + account + `<label>우리 동아리 프로젝트 소개<textarea name="introduction" rows="6" maxlength="3000" required>${esc(draft)}</textarea></label>
    <p>AI 평가에는 프로젝트 소개가 사용됩니다. 문제 인식, 아이템 적합성, 시장 조사, 차별성, 실현 가능성을 적어 주세요.</p>`,
    signup ? '가입하고 입장' : '소개 등록하고 입장'));
}

function ranking(rows, value, final = false) {
  const sorted = [...rows].sort((a, b) => value(b) - value(a));
  let previous, rank;
  const entries = [];
  for (const [index, row] of sorted.entries()) {
    const score = value(row);
    if (score !== previous) rank = index + 1;
    if (final && rank > 3) break;
    entries.push(`<li><strong>${rank}위</strong><span>${esc(row.name)}</span><b>${money(score)}</b></li>`);
    previous = score;
  }
  return entries.length ? `<ol>${entries.join('')}</ol>` : '<p>참여 동아리가 없습니다.</p>';
}

function confirmed(round, message, extra = '') {
  return hidden('round', round) + extra + `<label><input type="checkbox" name="confirm" value="yes" required> ${message}</label>`;
}

async function managerScreen(db, event, scores) {
  if (event.phase === 'setup') {
    return '<h1>행사 운영</h1>' + card('행사 준비', form('start',
      '<label>동아리당 초기 자금<input name="budget" type="number" min="1" max="1000000000" value="10000000" required></label>', '행사 시작'));
  }
  const round = event.round_id;
  const { results: clubs } = await db.prepare('SELECT * FROM club ORDER BY name').all();
  const ratings = clubs.map((club) => {
    const controls = hidden('club_id', club.id);
    const update = club.rate !== null && event.phase === 'live' ? form('update-rate',
      hidden('round', round) + controls + `<label>${esc(club.name)} 수익률 (%)<input name="rate" type="number" min="1" max="500" value="${club.rate}" required></label>`, '수익률 저장') : '';
    const reset = form('reset-club', confirmed(round, '이 동아리의 계정과 주고받은 투자를 삭제합니다.', controls), '이 동아리 초기화 및 삭제');
    return `<article><h3>${esc(club.name)}</h3><p>${esc(club.introduction)}</p>
      <p>입장 코드 <code>${esc(club.code)}</code></p><strong>${club.rate === null ? '소개 등록 대기' : `${club.rate}%`}</strong>${update}${reset}</article>`;
  }).join('');
  const total = (row) => row.assets + row.principal + row.profit;
  const standings = event.phase === 'ended'
    ? card('최종 합산 순위', ranking(scores, total, true))
    : card('최종 순위 미리보기', ranking(scores, total)) + card('자산 순위', ranking(scores, (row) => row.assets))
      + card('투자 이익 순위', ranking(scores, (row) => row.profit))
      + card('행사 종료', form('finish', confirmed(round, '투자를 마감하고 최종 순위를 공개합니다.'), '종료 및 결과 공개'));
  return '<h1>행사 운영</h1>' + card('동아리별 초기화 및 수익률', ratings) + standings
    + card('동아리로 입장', login())
    + card('새 라운드', form('restart', confirmed(round, '모든 동아리의 소개, 수익률, 투자 내역을 초기화합니다.'), '행사 다시 시작하기'));
}

async function dashboard(db, event, club) {
  if (!club.introduction) return `<h1>${esc(club.name)}</h1>` + introduction(event.round_id, club.name, '', false);
  const [score, options, history] = await db.batch([
    db.prepare('SELECT * FROM scores WHERE id=?').bind(club.id),
    db.prepare("SELECT id,name FROM club WHERE id<>? AND introduction<>'' ORDER BY name").bind(club.id),
    db.prepare('SELECT c.name, sum(i.amount) AS total, count(*) AS count FROM investment i JOIN club c ON c.id=i.sender WHERE i.recipient=? GROUP BY c.id ORDER BY c.name').bind(club.id),
  ]);
  const account = score.results[0];
  if (!account) return welcome(event.budget);
  const choices = options.results.map(({ id, name }) => `<option value="${id}">${esc(name)}</option>`).join('');
  const invest = choices && account.assets > 0 ? form('invest',
    hidden('round', event.round_id) + hidden('ticket', crypto.randomUUID())
    + `<label>투자할 동아리<select name="recipient" required><option value="">동아리 선택</option>${choices}</select></label>
    <label>투자 금액 (원)<input name="amount" type="number" inputmode="numeric" min="1" max="${account.assets}" required></label>`, '투자하기')
    : (choices ? '투자할 수 있는 잔액이 없습니다.' : '다른 동아리가 소개를 등록하면 투자할 수 있습니다.');
  const entries = history.results.map((row) => `<article><h3>${esc(row.name)}</h3><p>총 ${money(row.total)} · ${row.count}회 투자</p></article>`).join('');
  return `<small>투자 진행 중</small><h1>${esc(club.name)}</h1>`
    + card('우리 동아리 프로젝트 소개', `<p>${esc(club.introduction)}</p><details><summary>입장 비번</summary><p><code>${esc(club.code)}</code></p></details>`)
    + `<div class="metrics"><div><span>투자 가능 잔액</span><strong>${money(account.assets)}</strong></div>
      <div><span>받은 투자금</span><strong>${money(account.received)}</strong></div></div>`
    + card('내 투자 현황', `<p>초기 자금 ${money(event.budget)} · 보낸 투자금 ${money(account.principal)}</p>
      <p>최종 순위에는 잔액, 보낸 투자 원금, 투자 순이익이 모두 반영됩니다.</p>`)
    + card('받은 투자 내역', entries || '<p>아직 받은 투자가 없습니다.</p>') + card('모의투자', invest);
}

async function sign(env, identity, code) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.SESSION_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(`${identity}:${code}`));
  return `${identity}.${Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function identity(request, env) {
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)session=((?:admin|[0-9]+)\.[a-f0-9]{64})(?:;|$)/)?.[1];
  if (!cookie) return {};
  const id = cookie.split('.')[0];
  if (id === 'admin') {
    return { manager: cookie === await sign(env, id, env.ADMIN_CODE) };
  }
  const club = await env.DB.prepare('SELECT * FROM club WHERE id=?').bind(Number(id)).first();
  return { club: club && cookie === await sign(env, id, club.code) ? club : null };
}

class InputError extends Error {}
class QuotaError extends Error {}
function requireInput(condition, message = '입력 내용을 확인해 주세요.') {
  if (!condition) throw new InputError(message);
}
async function assess(env, draft) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: env.OPENAI_MODEL || 'gpt-4o-mini', response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: JSON.stringify([draft]) }] }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null))?.error;
    if (quotaErrors.has(error?.code) || quotaErrors.has(error?.type)) throw new QuotaError();
    throw new Error('AI request failed');
  }
  const result = await response.json();
  const { scores } = JSON.parse(result.choices[0].message.content);
  const keys = ['problem', 'fit', 'research', 'differentiation', 'feasibility'];
  if (scores.length !== 1 || Object.keys(scores[0]).length !== keys.length) throw new Error('Invalid AI result');
  const values = keys.map((key) => scores[0][key]);
  if (!values.every((value) => Number.isInteger(value) && value >= 1 && value <= 100)) throw new Error('Invalid AI score');
  return values.reduce((sum, score) => sum + score, 0);
}

async function projectRate(env, draft) {
  if (!await env.DB.prepare('SELECT id FROM assessment_fallback WHERE id=1').first()) {
    try {
      return await assess(env, draft);
    } catch (error) {
      if (!(error instanceof QuotaError)) throw error;
      await env.DB.prepare('INSERT OR IGNORE INTO assessment_fallback VALUES (1)').run();
    }
  }
  return 50 + Math.floor(Math.random() * 151);
}

async function submit(request, env, path, event) {
  const db = env.DB;
  if (request.headers.get('sec-fetch-site') === 'cross-site'
      || (request.headers.has('origin') && request.headers.get('origin') !== new URL(request.url).origin)) {
    return page('<p>행사 화면에서 다시 접속해 주세요.</p>', '', 403);
  }
  const text = await request.text();
  requireInput(text.length <= 65536);
  const data = new URLSearchParams(text);
  const field = (name) => (data.get(name) || '').trim();
  const integer = (name) => /^\d+$/.test(field(name)) ? Number(field(name)) : NaN;
  const round = event.round_id;
  if (path === '/login') {
    const code = field('code');
    if (code === env.ADMIN_CODE) return redirect('/', await sign(env, 'admin', code));
    const club = await db.prepare('SELECT id FROM club WHERE code=?').bind(code).first();
    requireInput(club, '입장 코드를 확인해 주세요.');
    return redirect('/', await sign(env, club.id, code));
  }
  if (path === '/logout') return redirect('/login', '');
  const { manager, club } = await identity(request, env);
  if (adminActions.has(path) && !manager) return page('<p>관리자만 행사를 운영할 수 있습니다.</p>', '', 403);
  if (path !== '/start') requireInput(integer('round') === round, '행사 화면을 새로고침하고 다시 시도하세요.');
  const current = "EXISTS (SELECT 1 FROM event WHERE id=1 AND phase='live' AND round_id=?)";

  if (path === '/signup' || path === '/introduce') {
    const signup = path === '/signup';
    requireInput(event.phase === 'live' && (signup || club), '현재 가입할 수 없습니다.');
    if (!signup && club.introduction) return redirect();
    const name = signup ? field('name') : club.name;
    const code = signup ? field('code') : club.code;
    const draft = field('introduction');
    requireInput(name.length >= 1 && name.length <= 80 && code.length >= 1 && code.length <= 80
      && draft.length >= 1 && draft.length <= 3000);
    if (signup) {
      requireInput(code !== env.ADMIN_CODE, '다른 입장 코드를 사용해 주세요.');
      const duplicate = await db.prepare('SELECT id FROM club WHERE name=? OR code=?').bind(name, code).first();
      requireInput(!duplicate, '이미 등록된 동아리 이름 또는 입장 코드입니다.');
    }
    let rate;
    try {
      rate = await projectRate(env, draft);
    } catch {
      return page('<p>AI 평가를 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.</p>'
        + introduction(round, name, draft, signup), '', 503);
    }
    if (signup) {
      const created = await db.prepare(`INSERT OR IGNORE INTO club(name,code,introduction,rate)
        SELECT ?,?,?,? WHERE ${current} RETURNING id`).bind(name, code, draft, rate, round).first();
      requireInput(created, '행사 상태가 바뀌었거나 동아리 이름 또는 코드가 이미 등록됐습니다.');
      return redirect('/', await sign(env, created.id, code));
    }
    const updated = await db.prepare(`UPDATE club SET introduction=?,rate=? WHERE id=? AND code=?
      AND introduction='' AND ${current}`).bind(draft, rate, club.id, code, round).run();
    requireInput(updated.meta.changes, '행사 상태가 변경되었습니다.');
  } else if (path === '/invest') {
    const recipient = integer('recipient');
    const amount = integer('amount');
    const ticket = field('ticket');
    requireInput(club?.introduction && event.phase === 'live' && Number.isSafeInteger(recipient)
      && recipient !== club.id && Number.isSafeInteger(amount) && amount > 0 && ticket && ticket.length <= 64);
    await db.prepare(`INSERT OR IGNORE INTO investment(ticket,sender,recipient,amount)
      SELECT ?,?,?,? FROM scores WHERE id=? AND assets>=? AND ${current}
      AND EXISTS (SELECT 1 FROM club WHERE id=? AND code=? AND introduction<>'')
      AND EXISTS (SELECT 1 FROM club WHERE id=? AND introduction<>'')`)
      .bind(ticket, club.id, recipient, amount, club.id, amount, round, club.id, club.code, recipient).run();
    const saved = await db.prepare('SELECT sender,recipient,amount FROM investment WHERE ticket=?').bind(ticket).first();
    requireInput(saved?.sender === club.id && saved.recipient === recipient && saved.amount === amount,
      '투자 대상과 남은 투자금을 확인해 주세요.');
    return redirect('/?invested');
  } else if (path === '/update-rate') {
    const rate = integer('rate');
    requireInput(Number.isSafeInteger(integer('club_id')) && Number.isSafeInteger(rate) && rate >= 1 && rate <= 500,
      '수익률은 1~500% 사이의 정수로 입력해 주세요.');
    const changed = await db.prepare(`UPDATE club SET rate=? WHERE id=? AND rate IS NOT NULL AND ${current}`)
      .bind(rate, integer('club_id'), round).run();
    requireInput(changed.meta.changes, '평가가 완료된 동아리를 선택해 주세요.');
  } else if (path === '/reset-club') {
    const id = integer('club_id');
    requireInput(field('confirm') === 'yes' && Number.isSafeInteger(id));
    const [deleted] = await db.batch([
      db.prepare("DELETE FROM club WHERE id=? AND EXISTS (SELECT 1 FROM event WHERE phase IN ('live','ended') AND round_id=?)").bind(id, round),
      db.prepare('UPDATE event SET round_id=round_id+1 WHERE round_id=? AND changes()=1').bind(round),
    ]);
    requireInput(deleted.meta.changes, '삭제할 동아리를 확인해 주세요.');
  } else if (path === '/restart') {
    requireInput(field('confirm') === 'yes' && ['live','ended'].includes(event.phase));
    const active = "EXISTS (SELECT 1 FROM event WHERE phase IN ('live','ended') AND round_id=?)";
    await db.batch([
      db.prepare(`DELETE FROM investment WHERE ${active}`).bind(round),
      db.prepare(`UPDATE club SET introduction='',rate=NULL WHERE ${active}`).bind(round),
      db.prepare("UPDATE event SET phase='live',round_id=round_id+1 WHERE round_id=? AND phase IN ('live','ended')").bind(round),
    ]);
  } else if (path === '/finish') {
    requireInput(field('confirm') === 'yes');
    const result = await db.prepare("UPDATE event SET phase='ended' WHERE phase='live' AND round_id=?").bind(round).run();
    requireInput(result.meta.changes, '행사 상태를 확인해 주세요.');
  } else if (path === '/start') {
    const budget = integer('budget');
    requireInput(Number.isSafeInteger(budget) && budget >= 1 && budget <= 1000000000);
    const result = await db.prepare("UPDATE event SET phase='live',budget=? WHERE phase='setup'").bind(budget).run();
    requireInput(result.meta.changes, '행사 상태를 확인해 주세요.');
  } else {
    return new Response('Not found', { status: 404 });
  }
  return redirect();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (!env.ADMIN_CODE || !env.SESSION_KEY) return new Response('행사 설정 중입니다.', { status: 503 });
      const event = await env.DB.prepare('SELECT phase,budget,round_id FROM event WHERE id=1').first();
      if (!event) return new Response('행사 설정 중입니다.', { status: 503 });
      if (request.method === 'POST') return await submit(request, env, path, event);
      if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
      const state = `${event.phase}-${event.round_id}`;
      if (path === '/phase' || path === '/state') {
        return new Response(path === '/phase' ? event.phase : state, { headers: { 'Cache-Control': 'no-store' } });
      }
      if (path === '/welcome') return page(welcome(event.budget));
      if (path === '/login') return page('<h1>모의투자 입장</h1>' + card('입장 코드', login())
        + (event.phase === 'live' ? introduction(event.round_id) : ''));
      if (path !== '/') return new Response('Not found', { status: 404 });
      const { manager, club } = await identity(request, env);
      let body;
      if (manager || event.phase === 'ended') {
        const { results: scores } = await env.DB.prepare('SELECT * FROM scores ORDER BY name').all();
        body = manager ? await managerScreen(env.DB, event, scores)
          : '<h1>최종 합산 순위</h1>' + ranking(scores, (row) => row.assets + row.principal + row.profit, true)
            + '<p><a href="/login">코드로 입장</a></p>';
        if (manager && await env.DB.prepare('SELECT id FROM assessment_fallback WHERE id=1').first()) {
          body = fallbackNotice + body;
        }
      } else if (club) {
        body = await dashboard(env.DB, event, club);
        if (url.searchParams.has('invested')) body = '<p role="status">투자가 반영되었습니다.</p>' + body;
      } else {
        body = welcome(event.budget);
      }
      if (manager || club) body += form('logout', '', '로그아웃');
      return page(body, state);
    } catch (error) {
      const expected = error instanceof InputError;
      if (!expected) console.error(error);
      const message = expected ? error.message : '잠시 후 다시 시도해 주세요.';
      return page(card('입력 확인', `<p>${esc(message)}</p><a href="/">행사 화면으로</a>`), '', expected ? 400 : 503);
    }
  },
};
