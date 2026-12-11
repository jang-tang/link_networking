// Link Demo Day v2 — 프로젝트 단위 모의투자 + People 네트워킹 (Cloudflare Workers + D1)
import { html, won, tags } from './lib/html.mjs';
import {
  hashPassword, checkPassword, personCookie, sessionPerson, adminCookie, isAdmin, clearCookie, checkAdminCode, randomToken,
} from './lib/auth.mjs';
import {
  loadEvent, board, invest, InvestError, available, projectWithMembers, revealed, forgetBoard,
  partnerCounts, partnersOf, talkRanking, notesBetween, luckyStmt, luckyState, luckyEligible, instaState, instaExchanged,
} from './lib/data.mjs';
import { QUESTIONS, questionById } from './lib/questions.mjs';
import * as V from './lib/views.mjs';
import { adminLogin, adminDashboard, adminAction, AdminInputError, exportData } from './lib/admin.mjs';

class InputError extends Error {}
const need = (condition, message) => { if (!condition) throw new InputError(message); };

const noStore = { 'Cache-Control': 'no-store' };
const htmlResponse = (body, status = 200, headers = {}) => new Response(String(body), {
  status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...noStore, ...headers },
});
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...noStore },
});
function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location, ...noStore });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 303, headers });
}
const safeNext = (next) => (typeof next === 'string' && /^\/[^/\\]/.test(next) ? next : '');

// 인스타 아이디: @, 프로필 주소를 붙여 넣어도 아이디만 남긴다
function cleanInstagram(value) {
  const v = String(value || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  if (!v) return '';
  if (!/^[A-Za-z0-9._]{1,30}$/.test(v)) throw new InputError('인스타그램 아이디는 영문·숫자·.·_ 로 30자까지예요.');
  return v.toLowerCase();
}

async function readForm(request) {
  const length = Number(request.headers.get('content-length') || 0);
  need(length <= 2_500_000, '보낸 내용이 너무 커요. 이미지를 더 작게 해 주세요.');
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new InputError('요청 형식이 올바르지 않아요. 화면을 새로고침해 주세요.');
  }
  const text = (name, max = 2000) => String(form.get(name) ?? '').trim().slice(0, max);
  return { form, text };
}

function sameOrigin(request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = request.headers.get('origin');
  return !origin || origin === new URL(request.url).origin;
}

function validImage(data) {
  if (!data) return null;
  need(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data), '이미지 형식을 확인해 주세요.');
  need(data.length <= 900_000, '이미지가 너무 커요.');
  return data;
}

function validLink(link) {
  if (!link) return '';
  try {
    const url = new URL(link);
    need(['http:', 'https:'].includes(url.protocol), '링크는 http(s)로 시작해야 해요.');
    return url.toString();
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError('링크 주소를 확인해 주세요.');
  }
}

async function myProject(db, me) {
  return me?.project_id ? db.prepare('SELECT * FROM project WHERE id=?').bind(me.project_id).first() : null;
}

// ---------------- GET ----------------
async function getRoute(ctx) {
  const { url, path, env, event, me } = ctx;
  const db = env.DB;
  const page = (opts) => htmlResponse(V.layout({ event, me, ...opts }));

  if (path === '/' || path === '/welcome') return me ? redirect('/projects') : page({ body: V.welcome(event), bare: true });
  if (path === '/signup') return me ? redirect('/projects') : page({ title: '가입', body: V.signup({ next: url.searchParams.get('next') }), bare: true });
  if (path === '/login') return me ? redirect('/projects') : page({ title: '로그인', body: V.login({ next: url.searchParams.get('next') }), bare: true });
  if (path === '/screen') return env.ASSETS.fetch(new Request(new URL('/screen.html', url)));

  if (path === '/api/live') {
    const data = await board(db);
    const out = { key: event.key, phase: event.phase, open: event.open, closesAt: event.closes_at, now: Date.now() };
    if (event.visible && event.phase !== 'setup') out.received = Object.fromEntries(data.projects.map((p) => [p.id, won(p.received)]));
    if (me?.project_id) {
      const team = await db.prepare('SELECT sent FROM project WHERE id=?').bind(me.project_id).first();
      if (team) out.available = won(available(event, team));
    }
    return json(out);
  }
  if (path === '/api/screen') {
    const [data, talkers, lucky] = await Promise.all([board(db), talkRanking(db, 10), luckyState(db)]);
    const eligible = await luckyEligible(db, talkers.map((t) => t.id));
    const showLive = event.phase === 'live' && event.visible;
    const list = event.phase === 'ended' ? revealed(data.projects, event.reveal) : showLive ? data.projects : [];
    return json({
      key: event.key, phase: event.phase, open: event.open, closesAt: event.closes_at, now: Date.now(), visible: event.visible,
      reveal: event.reveal, stats: data.stats, total: data.projects.length, budget: event.budget,
      ranking: list.map(({ id, name, team, received, rank, image_v }) => ({ id, name, team, received, rank, image: image_v ? `/img/p/${id}?v=${image_v}` : null })),
      recent: showLive ? data.recent.map((r) => ({ sender: r.sender, recipient: r.recipient, amount: r.amount })) : data.recent.map((r) => ({ sender: r.sender, recipient: r.recipient })),
      // 결과 발표: 개인 교류 순위는 공개 단계만큼만, 럭키드로우는 뽑힌 사람만 내려준다
      stage: event.phase === 'ended' ? event.stage : 'invest', talkReveal: event.talk_reveal,
      talkers: event.phase === 'ended' ? revealed(talkers, event.talk_reveal).map(({ rank, name, affiliation, count }) => ({ rank, name, affiliation, count })) : [],
      lucky: { holders: lucky.holders, eligible, max: lucky.max, winners: lucky.winners.map(({ seq, name, affiliation, lucky_no }) => ({ seq, name, affiliation, no: lucky_no })) },
    });
  }
  const image = path.match(/^\/img\/p\/(\d+)$/);
  if (image) {
    const row = await db.prepare('SELECT data FROM project_image WHERE project_id=?').bind(Number(image[1])).first();
    if (!row) return new Response('Not found', { status: 404 });
    const [, mime, b64] = row.data.match(/^data:([^;]+);base64,(.*)$/);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': mime, 'Cache-Control': 'public, max-age=31536000, immutable' } });
  }

  // 운영자
  if (path === '/admin') {
    if (!await isAdmin(ctx.request, env)) return page({ title: '운영자', body: adminLogin(), bare: true });
    return htmlResponse(V.layout({ event, title: '운영', bare: true, wide: true,
      body: await adminDashboard(db, event, { notice: url.searchParams.get('n') || '', origin: url.origin }) }));
  }
  if (path === '/admin/export.json') {
    if (!await isAdmin(ctx.request, env)) return redirect('/admin');
    return new Response(JSON.stringify(await exportData(db), null, 2), { headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="link-demo-day-${Date.now()}.json"`, ...noStore } });
  }

  // 초대 링크는 로그인 전에도 열 수 있게: 로그인/가입 후 이 주소로 돌아온다.
  const join = path.match(/^\/join\/([a-f0-9]{8,40})$/);
  if (join && !me) return redirect(`/signup?next=${encodeURIComponent(path)}`);

  if (!me) return redirect(`/login?next=${encodeURIComponent(path + url.search)}`);
  if (path === '/consent') return page({ title: '개인정보 동의', body: V.consentPage({ next: safeNext(url.searchParams.get('next')) }), bare: true });
  if (!me.consent_at) return redirect(`/consent?next=${encodeURIComponent(path + url.search)}`);

  if (join) {
    const project = await db.prepare('SELECT * FROM project WHERE invite=?').bind(join[1]).first();
    if (!project) return page({ body: V.message('초대 링크가 만료됐어요', '팀원에게 새 초대 링크를 받아 주세요.', '/me') });
    return page({ title: '팀 합류', body: V.joinPage({ project, me }) });
  }
  if (path === '/onboarding/profile') return page({ title: '프로필', body: V.profileForm(me, { onboarding: true, next: safeNext(url.searchParams.get('next')) }), bare: true });
  if (path === '/onboarding/team') return page({ title: '팀', body: V.teamChoice(), bare: true });

  if (path === '/projects') {
    const [{ results: projects }, mine] = await Promise.all([
      db.prepare('SELECT id,name,team,pitch,tags,received,image_v FROM project').all(), myProject(db, me)]);
    return page({ title: '프로젝트', tab: 'projects', body: V.projectsList({ event, me, projects, myProject: mine }) });
  }
  if (path === '/projects/new') {
    if (me.project_id) return redirect(`/projects/${me.project_id}/edit`);
    return page({ title: '프로젝트 등록', tab: 'projects', body: V.projectForm() });
  }
  const projectPath = path.match(/^\/projects\/(\d+)(\/edit)?$/);
  if (projectPath) {
    const project = await projectWithMembers(db, Number(projectPath[1]));
    if (!project) return page({ tab: 'projects', body: V.message('프로젝트를 찾을 수 없어요', '삭제됐거나 주소가 잘못됐어요.', '/projects') });
    if (projectPath[2]) {
      if (me.project_id !== project.id) return redirect(`/projects/${project.id}`);
      return page({ title: '프로젝트 수정', tab: 'me', body: V.projectForm(project, { isNew: false }) });
    }
    const done = Number(url.searchParams.get('done')) || 0;
    return page({ title: project.name, tab: 'projects', body: V.projectDetail({
      event, me, project, myProject: await myProject(db, me), ticket: crypto.randomUUID(), done }) });
  }
  if (path === '/people') {
    const [{ results: people }, { results: projects }] = await db.batch([
      db.prepare('SELECT id,name,affiliation,role,field,interests,hobbies,project_id FROM person'),
      db.prepare('SELECT id,name FROM project'),
    ]);
    const projectNames = Object.fromEntries(projects.map((p) => [p.id, p.name]));
    const [counts, mine, insta] = await Promise.all([partnerCounts(db), partnersOf(db, me.id), instaExchanged(db, me.id)]);
    return page({ title: '사람들', tab: 'people', body: V.peopleList({ me, people, projectNames, counts, talked: new Set(mine.map((p) => p.id)), insta }) });
  }
  const personPath = path.match(/^\/people\/(\d+)$/);
  if (personPath) {
    const person = await db.prepare('SELECT * FROM person WHERE id=?').bind(Number(personPath[1])).first();
    if (!person) return page({ tab: 'people', body: V.message('사람을 찾을 수 없어요', '계정이 삭제됐을 수 있어요.', '/people') });
    const project = person.project_id ? await db.prepare('SELECT id,name,pitch,image_v FROM project WHERE id=?').bind(person.project_id).first() : null;
    const [counts, notes, insta] = await Promise.all([partnerCounts(db), notesBetween(db, me.id, person.id),
      person.id === me.id ? 'none' : instaState(db, me.id, person.id)]);
    return page({ title: person.name, tab: 'people', body: V.personDetail({ me, person, project, count: counts[person.id] || 0, notesWith: notes.length, insta }) });
  }
  if (path === '/talk') {
    // 커피챗 카드는 사람 프로필에서 1:1로만 연다.
    const withId = Number(url.searchParams.get('with'));
    const other = withId && withId !== me.id ? await db.prepare('SELECT * FROM person WHERE id=?').bind(withId).first() : null;
    if (!other) return redirect('/people');
    const [notes, insta, counts] = await Promise.all([notesBetween(db, me.id, other.id), instaState(db, me.id, other.id), partnerCounts(db)]);
    const q = Number(url.searchParams.get('q'));
    const done = new Set(notes.filter((n) => n.author_id === me.id).map((n) => n.qid));
    const firstOpen = Math.max(0, QUESTIONS.findIndex((x) => !done.has(x.id)));
    const start = url.searchParams.has('q') && Number.isInteger(q) && q >= 0 && q < QUESTIONS.length ? q : firstOpen;
    return page({ title: `${other.name}님과 커피챗`, tab: 'people', body: V.talk({ me, other, start, notes, insta, closed: event.talkClosed, partners: counts[me.id] || 0 }) });
  }
  if (path === '/ranking') {
    const [data, talkers] = await Promise.all([board(db, true), talkRanking(db, 10)]);
    return page({ title: '순위', tab: 'ranking', body: V.ranking({ event, data, talkers }) });
  }
  if (path === '/me') {
    const project = me.project_id ? await projectWithMembers(db, me.project_id) : null;
    let sent = [];
    let received = [];
    if (project) {
      const [s, r] = await db.batch([
        db.prepare(`SELECT t.amount, t.created_at, p.name, m.name AS by FROM trade t JOIN project p ON p.id=t.recipient
          LEFT JOIN person m ON m.id=t.person_id WHERE t.sender=? ORDER BY t.created_at DESC, t.rowid DESC`).bind(project.id),
        db.prepare(`SELECT p.name, sum(t.amount) AS total, count(*) AS count FROM trade t JOIN project p ON p.id=t.sender
          WHERE t.recipient=? GROUP BY p.id ORDER BY total DESC`).bind(project.id),
      ]);
      sent = s.results;
      received = event.visible || event.reveal >= 4 ? r.results : [];
    }
    const [partners, insta] = await Promise.all([partnersOf(db, me.id), instaExchanged(db, me.id)]);
    return page({ title: '나', tab: 'me', body: V.mePage({ event, me, project, sent, received, origin: url.origin, partners, insta }) });
  }
  if (path === '/me/edit') return page({ title: '프로필 수정', tab: 'me', body: V.profileForm(me, { next: safeNext(url.searchParams.get('next')) }) });
  return htmlResponse(V.layout({ event, me, body: V.message('페이지가 없어요', '주소를 다시 확인해 주세요.', '/projects') }), 404);
}

// ---------------- POST ----------------
async function postRoute(ctx) {
  const { request, path, env, event, me } = ctx;
  const db = env.DB;
  if (!sameOrigin(request)) return htmlResponse('행사 화면에서 다시 시도해 주세요.', 403);
  const { form, text } = await readForm(request);
  const page = (opts, status = 200) => htmlResponse(V.layout({ event, me, ...opts }), status);

  if (path === '/signup') {
    const values = { name: text('name', 20), username: text('username', 20).toLowerCase(), next: safeNext(text('next')),
      agree: form.get('agree_privacy') === '1' && form.get('agree_age') === '1' };
    const password = String(form.get('password') || '');
    const fail = (error) => page({ title: '가입', bare: true, body: V.signup(values, error) }, 400);
    if (!values.name) return fail('이름을 입력해 주세요.');
    if (!/^[a-z0-9_.]{3,20}$/.test(values.username)) return fail('아이디는 영문·숫자·_·. 으로 3~20자예요.');
    if (password.length < 4 || password.length > 64) return fail('비밀번호는 4자 이상이에요.');
    if (form.get('agree_privacy') !== '1' || form.get('agree_age') !== '1') return fail('필수 항목에 동의해 주세요.');
    const pw = await hashPassword(password);
    const created = await db.prepare('INSERT OR IGNORE INTO person(username,pw,name,consent_at) VALUES (?,?,?,unixepoch()) RETURNING *')
      .bind(values.username, pw, values.name).first();
    if (!created) return fail('이미 사용 중인 아이디예요. 다른 아이디를 골라 주세요.');
    forgetBoard();
    // 초대 링크로 들어왔다면 프로필 입력 후 그 링크로 돌아간다.
    return redirect(values.next ? `/onboarding/profile?next=${encodeURIComponent(values.next)}` : '/onboarding/profile', [await personCookie(env, created)]);
  }
  if (path === '/login') {
    const values = { username: text('username', 20).toLowerCase(), next: safeNext(text('next')) };
    const person = await db.prepare('SELECT * FROM person WHERE username=?').bind(values.username).first();
    if (!person || !await checkPassword(String(form.get('password') || ''), person.pw)) {
      return page({ title: '로그인', bare: true, body: V.login(values, '아이디 또는 비밀번호가 맞지 않아요.') }, 400);
    }
    return redirect(values.next || '/projects', [await personCookie(env, person)]);
  }
  if (path === '/logout') return redirect('/', [clearCookie('sid')]);

  if (path === '/admin/login') {
    if (!checkAdminCode(env, text('code', 200))) return page({ title: '운영자', bare: true, body: adminLogin('운영자 코드가 맞지 않아요.') }, 400);
    return redirect('/admin', [await adminCookie(env)]);
  }
  if (path === '/admin/logout') return redirect('/', [clearCookie('adm')]);
  if (path === '/admin/act') {
    if (!await isAdmin(request, env)) return redirect('/admin');
    try {
      const notice = await adminAction(db, event, form);
      // 임시 비밀번호는 주소창·기록에 남지 않도록 리다이렉트 없이 바로 보여 준다.
      if (form.get('do') === 'reset_pw') {
        return htmlResponse(V.layout({ event: await loadEvent(db), title: '운영', bare: true, wide: true,
          body: await adminDashboard(db, await loadEvent(db), { notice, origin: new URL(request.url).origin }) }));
      }
      return redirect(notice ? `/admin?n=${encodeURIComponent(notice)}` : '/admin');
    } catch (error) {
      if (error instanceof AdminInputError) return redirect(`/admin?n=${encodeURIComponent(error.message)}`);
      throw error;
    }
  }

  if (!me) return redirect('/login');

  if (path === '/consent') {
    const next = safeNext(text('next'));
    if (form.get('agree_privacy') !== '1' || form.get('agree_age') !== '1') {
      return page({ title: '개인정보 동의', bare: true, body: V.consentPage({ next, error: '필수 항목에 동의해 주세요.' }) }, 400);
    }
    await db.prepare('UPDATE person SET consent_at=unixepoch() WHERE id=? AND consent_at IS NULL').bind(me.id).run();
    return redirect(next || '/projects');
  }
  if (!me.consent_at) return redirect('/consent');

  if (path === '/me/edit') {
    const onboarding = form.get('onboarding') === '1';
    const next = safeNext(text('next'));
    if (!(onboarding && form.get('skip'))) {
      const name = onboarding ? me.name : text('name', 20);
      const fail = (error) => page({ title: '프로필', body: V.profileForm({ ...me, instagram: text('instagram', 80) }, { error, onboarding, next }) }, 400);
      if (!name) return fail('이름을 입력해 주세요.');
      let instagram;
      try { instagram = cleanInstagram(text('instagram', 80)); } catch (error) { return fail(error.message); }
      await db.prepare(`UPDATE person SET name=?, affiliation=?, role=?, field=?, interests=?, career=?, hobbies=?, goal=?, instagram=? WHERE id=?`)
        .bind(name, text('affiliation', 40), text('role', 30), text('field', 60), tags(text('interests', 240)).join(', '),
          text('career', 400), text('hobbies', 80), text('goal', 80), instagram, me.id).run();
    }
    if (!onboarding) return redirect(next || '/me');
    return redirect(next || (me.project_id ? '/projects' : '/onboarding/team'));
  }

  if (path === '/projects/new' || /^\/projects\/\d+\/edit$/.test(path)) {
    const isNew = path === '/projects/new';
    const id = isNew ? null : Number(path.split('/')[2]);
    const values = { id, name: text('name', 30), team: text('team', 30), pitch: text('pitch', 70), description: text('description', 1500),
      tags: tags(text('tags', 240)).join(', '), link: text('link', 300) };
    const fail = (error) => page({ title: '프로젝트', body: V.projectForm(values, { error, isNew }) }, 400);
    try {
      need(values.name && values.pitch, '프로젝트 이름과 한 줄 피치는 꼭 필요해요.');
      values.link = validLink(values.link);
      const image = validImage(text('image', 900_000));
      if (isNew) {
        need(!me.project_id, '이미 팀에 속해 있어요. 먼저 팀에서 나와 주세요.');
        const created = await db.prepare(`INSERT OR IGNORE INTO project(name,team,pitch,description,link,tags,owner_id,invite,image_v)
          VALUES (?,?,?,?,?,?,?,?,?) RETURNING id`).bind(values.name, values.team, values.pitch, values.description, values.link,
          values.tags, me.id, randomToken(), image ? 1 : 0).first();
        need(created, '같은 이름의 프로젝트가 이미 있어요. 팀원이 먼저 등록했다면 초대 링크로 합류해 주세요.');
        await db.batch([
          db.prepare('UPDATE person SET project_id=? WHERE id=?').bind(created.id, me.id),
          ...(image ? [db.prepare('INSERT OR REPLACE INTO project_image(project_id,data) VALUES (?,?)').bind(created.id, image)] : []),
        ]);
        forgetBoard();
        return redirect('/me#team');
      }
      need(me.project_id === id, '우리 팀 프로젝트만 수정할 수 있어요.');
      const clash = await db.prepare('SELECT id FROM project WHERE name=? AND id<>?').bind(values.name, id).first();
      need(!clash, '같은 이름의 프로젝트가 이미 있어요.');
      await db.batch([
        db.prepare('UPDATE project SET name=?,team=?,pitch=?,description=?,link=?,tags=? WHERE id=?')
          .bind(values.name, values.team, values.pitch, values.description, values.link, values.tags, id),
        ...(image ? [db.prepare('INSERT OR REPLACE INTO project_image(project_id,data) VALUES (?,?)').bind(id, image),
          db.prepare('UPDATE project SET image_v=image_v+1 WHERE id=?').bind(id)] : []),
      ]);
      forgetBoard();
      return redirect(`/projects/${id}`);
    } catch (error) {
      if (error instanceof InputError) return fail(error.message);
      throw error;
    }
  }

  const investPath = path.match(/^\/projects\/(\d+)\/invest$/);
  if (investPath) {
    const recipient = Number(investPath[1]);
    const man = text('man', 12);
    const ticket = text('ticket', 64);
    const back = (message) => page({ title: '투자', tab: 'projects', body: html`<p class="flash is-error" role="alert">${message}</p>
      <a class="btn primary" href="/projects/${recipient}">프로젝트로 돌아가기</a>` }, 400);
    if (!me.project_id) return back('투자는 프로젝트 팀원만 할 수 있어요.');
    if (!/^\d{1,9}$/.test(man) || Number(man) < 1) return back('투자 금액을 만원 단위로 입력해 주세요.');
    if (!/^[a-f0-9-]{36}$/.test(ticket)) return back('화면을 새로고침한 뒤 다시 시도해 주세요.');
    try {
      await invest(db, { ticket, personId: me.id, sender: me.project_id, recipient, amount: Number(man) * 10000 });
    } catch (error) {
      if (error instanceof InvestError) return back(error.message);
      throw error;
    }
    return redirect(`/projects/${recipient}?done=${Number(man) * 10000}`);
  }

  const talkPost = path.match(/^\/talk\/(\d+)$/);
  if (talkPost) {
    const otherId = Number(talkPost[1]);
    const qid = text('qid', 40);
    const answer = text('answer', 40);
    need(otherId !== me.id && questionById(qid), '커피챗 카드를 다시 열어 주세요.');
    need(answer, '답을 한 줄로 적어 주세요.');
    need(!event.talkClosed, '결과 발표가 시작되어 커피챗 기록이 마감됐어요.');
    // 기록 + (커피챗한 사람이 3명이 되면) 두 사람의 럭키드로우 번호 부여를 한 트랜잭션으로
    const [saved] = await db.batch([
      db.prepare(`INSERT INTO talk_note(author_id,subject_id,qid,answer)
        SELECT ?1,?2,?3,?4 WHERE EXISTS (SELECT 1 FROM person WHERE id=?2)
        ON CONFLICT(author_id,subject_id,qid) DO UPDATE SET answer=excluded.answer`).bind(me.id, otherId, qid, answer),
      luckyStmt(db, me.id), luckyStmt(db, otherId),
    ]);
    need(saved.meta.changes, '상대를 찾을 수 없어요.');
    forgetBoard();
    // 다음으로 아직 기록하지 않은 질문으로 이동
    const notes = await notesBetween(db, me.id, otherId);
    const done = new Set(notes.filter((n) => n.author_id === me.id).map((n) => n.qid));
    const from = QUESTIONS.findIndex((x) => x.id === qid);
    let next = from;
    for (let i = 1; i <= QUESTIONS.length; i += 1) {
      const idx = (from + i) % QUESTIONS.length;
      if (!done.has(QUESTIONS[idx].id)) { next = idx; break; }
    }
    return redirect(`/talk?with=${otherId}&q=${next}`);
  }

  const instaPost = path.match(/^\/insta\/(\d+)(\/cancel)?$/);
  if (instaPost) {
    const otherId = Number(instaPost[1]);
    need(otherId !== me.id, '나와는 교환할 수 없어요.');
    if (instaPost[2]) {
      await db.prepare('DELETE FROM insta_share WHERE from_id=? AND to_id=?').bind(me.id, otherId).run();
    } else {
      need(me.instagram, '내 인스타 아이디를 먼저 등록해 주세요.');
      await db.prepare('INSERT OR IGNORE INTO insta_share(from_id,to_id) SELECT ?1,?2 WHERE EXISTS (SELECT 1 FROM person WHERE id=?2)').bind(me.id, otherId).run();
    }
    return redirect(`/talk?with=${otherId}#insta`);
  }

  const join = path.match(/^\/join\/([a-f0-9]{8,40})$/);
  if (join) {
    const project = await db.prepare('SELECT id FROM project WHERE invite=?').bind(join[1]).first();
    if (!project) return page({ body: V.message('초대 링크가 만료됐어요', '팀원에게 새 초대 링크를 받아 주세요.', '/me') }, 404);
    await db.prepare('UPDATE person SET project_id=? WHERE id=?').bind(project.id, me.id).run();
    forgetBoard();
    return redirect(`/projects/${project.id}`);
  }
  if (path === '/team/leave') {
    await db.prepare('UPDATE person SET project_id=NULL WHERE id=?').bind(me.id).run();
    forgetBoard();
    return redirect('/me');
  }
  if (path === '/team/remove') {
    const target = Number(form.get('person'));
    if (me.project_id && target !== me.id) {
      // 내보낸 사람이 링크로 바로 돌아오지 못하도록 초대 링크도 새로 만든다.
      await db.batch([
        db.prepare('UPDATE person SET project_id=NULL WHERE id=? AND project_id=?').bind(target, me.project_id),
        db.prepare('UPDATE project SET invite=? WHERE id=?').bind(randomToken(), me.project_id),
      ]);
      forgetBoard();
    }
    return redirect('/me#team');
  }
  return htmlResponse('Not found', 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (!env.ADMIN_CODE || !env.SESSION_KEY) return new Response('행사 설정 중입니다.', { status: 503 });
      const event = await loadEvent(env.DB);
      if (!event) return new Response('행사 설정 중입니다.', { status: 503 });
      const me = await sessionPerson(request, env);
      const ctx = { request, url, path, env, event, me };
      if (request.method === 'POST') return await postRoute(ctx);
      if (request.method === 'GET' || request.method === 'HEAD') return await getRoute(ctx);
      return new Response('Method not allowed', { status: 405 });
    } catch (error) {
      if (error instanceof InputError) {
        return htmlResponse(V.layout({ body: V.message('입력을 확인해 주세요', error.message, '/projects') }), 400);
      }
      console.error(error);
      return htmlResponse(V.layout({ body: V.message('잠시 후 다시 시도해 주세요', '일시적인 오류가 났어요. 입력한 투자가 있다면 ‘나’ 화면에서 반영됐는지 확인해 주세요.', '/projects') }), 503);
    }
  },
};
