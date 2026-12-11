import { html, raw, won, ago } from './html.mjs';
import { board, integrity, recomputeSql, forgetBoard, revealed } from './data.mjs';
import { hashPassword } from './auth.mjs';

const PHASE = { setup: '등록 중 (투자 닫힘)', live: '투자 진행 중', ended: '투자 마감' };
const REVEAL = ['발표 전', '4위 이하 공개', '3위 공개', '2위 공개', '1위 공개 (완료)'];

export function adminLogin(error = '') {
  return html`<section class="auth"><p class="eyebrow">ADMIN</p><h1>운영자 입장</h1>
    ${error ? html`<p class="flash is-error">${error}</p>` : ''}
    <form method="post" action="/admin/login" class="stack"><label class="field"><span class="label">운영자 코드</span>
    <input name="code" type="password" required autocomplete="current-password"></label><button class="btn primary block">입장</button></form></section>`;
}

const act = (action, label, { cls = 'btn small', fields = '', confirm = '' } = {}) => html`<form method="post" action="/admin/act" class="inline" ${confirm ? raw(`data-confirm="${confirm}"`) : ''}>
  <input type="hidden" name="do" value="${action}">${fields}<button class="${cls}">${label}</button></form>`;
const hidden = (name, value) => html`<input type="hidden" name="${name}" value="${value}">`;

export async function adminDashboard(db, event, { notice = '', origin = '' } = {}) {
  const data = await board(db, true);
  const [people, trades, broken] = await Promise.all([
    db.prepare(`SELECT p.id, p.name, p.username, p.affiliation, pr.name AS project FROM person p
      LEFT JOIN project pr ON pr.id=p.project_id ORDER BY p.id DESC`).all(),
    db.prepare(`SELECT t.ticket, t.amount, t.created_at, s.name AS sender, r.name AS recipient, m.name AS who FROM trade t
      JOIN project s ON s.id=t.sender JOIN project r ON r.id=t.recipient LEFT JOIN person m ON m.id=t.person_id
      ORDER BY t.created_at DESC, t.rowid DESC LIMIT 60`).all(),
    integrity(db),
  ]);
  const large = event.budget * 0.5;
  const minutes = [5, 10, 15, 30];
  const nextReveal = event.reveal < 4 ? revealed(data.projects, event.reveal + 1).filter((p) => !revealed(data.projects, event.reveal).includes(p)) : [];

  const control = html`<section class="admin-card"><h2>행사 진행</h2>
    <div class="kv"><span>현재 상태</span><b>${PHASE[event.phase]}${event.phase === 'live' && !event.open ? ' · 마감 시각 지남' : ''}</b></div>
    ${event.closes_at ? html`<div class="kv"><span>마감 예정</span><b data-countdown="${event.closes_at}"></b></div>` : ''}
    <div class="kv"><span>팀당 투자금</span><b>${won(event.budget)}</b></div>
    <div class="admin-actions">
    ${event.phase === 'setup' ? html`
      <form method="post" action="/admin/act" class="inline"><input type="hidden" name="do" value="budget">
        <input name="man" type="number" min="1" max="100000" value="${Math.floor(event.budget / 10000)}" aria-label="팀당 투자금(만원)"> 만원 <button class="btn small ghost">투자금 변경</button></form>
      ${act('open', '▶ 투자 시작', { cls: 'btn primary', confirm: '투자를 시작할까요? 모든 팀이 바로 투자할 수 있게 됩니다.' })}` : ''}
    ${event.phase === 'live' ? html`
      <div class="group"><span>마감 카운트다운</span>${minutes.map((m) => act('deadline', `${m}분 후`, { fields: hidden('minutes', m) }))}
        ${event.closes_at ? act('deadline', '해제', { cls: 'btn small ghost', fields: hidden('minutes', 0) }) : ''}</div>
      ${act('close', '■ 지금 투자 마감', { cls: 'btn danger', confirm: '지금 바로 투자를 마감할까요?' })}` : ''}
    ${event.phase === 'ended' ? html`
      <div class="group"><span>결과 발표 · ${REVEAL[event.reveal]}</span>
        ${event.reveal < 4 ? act('reveal', `다음 공개 ▶ ${nextReveal.length ? `(${nextReveal.map((p) => p.name).join(', ')})` : ''}`, { cls: 'btn primary' }) : ''}
        ${event.reveal > 0 ? act('reveal_reset', '발표 처음으로', { cls: 'btn small ghost' }) : ''}</div>
      ${act('reopen', '투자 다시 열기', { cls: 'btn small ghost', confirm: '마감을 취소하고 투자를 다시 열까요? 발표 단계도 처음으로 돌아갑니다.' })}` : ''}
    ${event.phase !== 'setup' ? act('visible', event.visible ? '참가자 순위 숨기기 (블라인드)' : '참가자 순위 공개', { cls: 'btn small ghost' }) : ''}
    </div>
    <p class="fine">대형 화면: <a href="/screen" target="_blank">${origin}/screen</a> · 진행 안내 슬라이드: <a href="/screen?guide=1" target="_blank">/screen?guide=1</a> · 참가자 입장: ${origin}</p></section>`;

  const stats = html`<section class="admin-card"><h2>현황</h2><div class="stats">
    <div><span>참가자</span><b>${data.stats.people}</b></div><div><span>프로젝트</span><b>${data.stats.projects}</b></div>
    <div><span>투자 횟수</span><b>${data.stats.trades}</b></div><div><span>총 투자</span><b>${won(data.stats.total)}</b></div><div><span>대화 기록</span><b>${data.stats.notes}</b></div></div>
    ${broken.length ? html`<p class="flash is-error">누적값 불일치 ${broken.length}건: ${broken.map((b) => b.name).join(', ')}</p>${act('recompute', '거래 기록으로 다시 계산', { cls: 'btn small' })}`
    : html`<p class="fine ok">✓ 정합성 확인: 모든 팀의 누적 금액이 거래 기록과 일치하고, 초기 자금을 넘은 팀이 없습니다.</p>`}
    <a class="btn small ghost" href="/admin/export.json">데이터 백업 (JSON)</a></section>`;

  const rankingCard = html`<section class="admin-card"><h2>순위 (받은 투자금)</h2><ol class="admin-list">${data.projects.map((p) => html`<li>
    <span class="rank">${p.rank}</span><span class="grow"><b><a href="/projects/${p.id}">${p.name}</a></b> <small>${p.team} · 팀원 ${p.members} · 보냄 ${won(p.sent)}</small></span><b>${won(p.received)}</b>
    ${act('delete_project', '삭제', { cls: 'text-btn danger', fields: hidden('id', p.id), confirm: `${p.name} 프로젝트를 삭제할까요? 주고받은 투자도 모두 취소됩니다.` })}</li>`)}</ol></section>`;

  const tradeCard = html`<section class="admin-card"><h2>최근 투자 ${trades.results.length}</h2>
    <p class="fine">팀 투자금의 50% 이상을 한 번에 보낸 거래는 강조 표시됩니다.</p><ul class="admin-list">${trades.results.map((t) => html`<li class="${t.amount >= large ? 'is-flag' : ''}">
    <span class="grow"><b>${t.sender} → ${t.recipient}</b> <small>${t.who || '?'} · ${ago(t.created_at)}</small></span><b>${won(t.amount)}</b>
    ${act('cancel_trade', '취소', { cls: 'text-btn danger', fields: hidden('ticket', t.ticket), confirm: '이 투자를 취소할까요? 금액이 보낸 팀에 돌아갑니다.' })}</li>`)}</ul></section>`;

  const peopleCard = html`<section class="admin-card"><h2>참가자 ${people.results.length}</h2>
    <input class="search" type="search" placeholder="이름·아이디 검색" data-filter=".admin-people li"><ul class="admin-list admin-people">${people.results.map((p) => html`<li data-search="${`${p.name} ${p.username} ${p.project || ''}`.toLowerCase()}">
    <span class="grow"><b>${p.name}</b> <small>@${p.username}${p.project ? ` · ${p.project}` : ''}</small></span>
    ${act('reset_pw', '비번 초기화', { cls: 'text-btn', fields: hidden('id', p.id) })}
    ${act('delete_person', '삭제', { cls: 'text-btn danger', fields: hidden('id', p.id), confirm: `${p.name} 계정을 삭제할까요?` })}</li>`)}</ul></section>`;

  const danger = html`<section class="admin-card danger-zone"><h2>초기화</h2>
    ${act('reset_trades', '투자 기록만 초기화 (계정·프로젝트 유지, 등록 단계로)', { cls: 'btn small danger', confirm: '모든 투자 기록을 지우고 등록 단계로 돌아갑니다. 계속할까요?' })}
    ${act('wipe_all', '전체 데이터 삭제 (행사 종료 후 개인정보 정리)', { cls: 'btn small danger', confirm: '참가자·프로젝트·투자 데이터를 모두 삭제합니다. 되돌릴 수 없습니다. 먼저 백업하세요. 계속할까요?' })}</section>`;

  return html`<div class="section-head"><div><p class="eyebrow">ADMIN</p><h1>행사 운영</h1></div>
    <form method="post" action="/admin/logout"><button class="btn small ghost">나가기</button></form></div>
    ${notice ? html`<p class="flash" role="status">${notice}</p>` : ''}
    <div class="admin-grid" data-autorefresh="15">${control}${stats}${rankingCard}${tradeCard}${peopleCard}${danger}</div>`;
}

export class AdminInputError extends Error {}

// 반환값: 안내 문구(없으면 빈 문자열)
export async function adminAction(db, event, form) {
  const action = form.get('do');
  const id = Number(form.get('id'));
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  forgetBoard();
  switch (action) {
    case 'budget': {
      const man = Number(form.get('man'));
      if (!Number.isInteger(man) || man < 1 || man > 100000) throw new AdminInputError('투자금은 1~100,000만원 사이로 입력하세요.');
      await run("UPDATE event SET budget=? WHERE id=1 AND phase='setup'", man * 10000);
      return `팀당 투자금을 ${won(man * 10000)}으로 정했습니다.`;
    }
    case 'open':
      await run("UPDATE event SET phase='live', reveal=0 WHERE id=1 AND phase='setup'");
      return '투자를 시작했습니다.';
    case 'deadline': {
      const minutes = Number(form.get('minutes'));
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 180) throw new AdminInputError('마감 시간을 확인하세요.');
      await run("UPDATE event SET closes_at=? WHERE id=1 AND phase='live'", minutes ? Date.now() + minutes * 60000 : null);
      return minutes ? `${minutes}분 뒤 투자가 자동으로 닫힙니다.` : '마감 카운트다운을 해제했습니다.';
    }
    case 'close':
      await run("UPDATE event SET phase='ended', closes_at=NULL, reveal=0 WHERE id=1 AND phase='live'");
      return '투자를 마감했습니다. 결과 발표를 진행하세요.';
    case 'reopen':
      await run("UPDATE event SET phase='live', closes_at=NULL, reveal=0 WHERE id=1 AND phase='ended'");
      return '투자를 다시 열었습니다.';
    case 'visible':
      await run('UPDATE event SET board_visible = 1 - board_visible WHERE id=1');
      return event.visible ? '참가자 순위를 숨겼습니다(블라인드).' : '참가자 순위를 공개했습니다.';
    case 'reveal':
      await run("UPDATE event SET reveal = min(4, reveal + 1) WHERE id=1 AND phase='ended'");
      return '';
    case 'reveal_reset':
      await run('UPDATE event SET reveal = 0 WHERE id=1');
      return '';
    case 'recompute':
      await db.prepare(recomputeSql).run();
      return '누적 금액을 거래 기록으로 다시 계산했습니다.';
    case 'cancel_trade':
      await db.batch([db.prepare('DELETE FROM trade WHERE ticket=?').bind(String(form.get('ticket'))), db.prepare(recomputeSql)]);
      return '투자를 취소했습니다.';
    case 'delete_project':
      await db.batch([
        db.prepare('UPDATE person SET project_id=NULL WHERE project_id=?').bind(id),
        db.prepare('DELETE FROM trade WHERE sender=?1 OR recipient=?1').bind(id),
        db.prepare('DELETE FROM project_image WHERE project_id=?').bind(id),
        db.prepare('DELETE FROM project WHERE id=?').bind(id),
        db.prepare(recomputeSql),
      ]);
      return '프로젝트를 삭제했습니다.';
    case 'delete_person':
      await db.batch([db.prepare('UPDATE trade SET person_id=NULL WHERE person_id=?').bind(id),
        db.prepare('DELETE FROM talk_note WHERE author_id=?1 OR subject_id=?1').bind(id), db.prepare('DELETE FROM person WHERE id=?').bind(id)]);
      return '계정을 삭제했습니다.';
    case 'reset_pw': {
      const temp = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
      const person = await db.prepare('SELECT name, username FROM person WHERE id=?').bind(id).first();
      if (!person) throw new AdminInputError('참가자를 찾을 수 없습니다.');
      await run('UPDATE person SET pw=? WHERE id=?', await hashPassword(temp), id);
      return `${person.name}(@${person.username})님의 임시 비밀번호: ${temp} — 본인에게 직접 알려 주세요.`;
    }
    case 'reset_trades':
      await db.batch([
        db.prepare('DELETE FROM trade'),
        db.prepare('UPDATE project SET sent=0, received=0'),
        db.prepare("UPDATE event SET phase='setup', closes_at=NULL, reveal=0, board_visible=1, round_id=round_id+1 WHERE id=1"),
      ]);
      return '투자 기록을 초기화하고 등록 단계로 돌아갔습니다.';
    case 'wipe_all':
      await db.batch([
        db.prepare('DELETE FROM trade'), db.prepare('DELETE FROM talk_note'), db.prepare('UPDATE person SET project_id=NULL'),
        db.prepare('DELETE FROM project_image'), db.prepare('DELETE FROM project'), db.prepare('DELETE FROM person'),
        db.prepare("UPDATE event SET phase='setup', closes_at=NULL, reveal=0, board_visible=1, round_id=round_id+1 WHERE id=1"),
      ]);
      return '모든 데이터를 삭제했습니다.';
    default:
      throw new AdminInputError('알 수 없는 요청입니다.');
  }
}

export async function exportData(db) {
  const [event, projects, people, trades, notes] = await db.batch([
    db.prepare('SELECT * FROM event'),
    db.prepare('SELECT id,name,team,pitch,description,link,tags,owner_id,sent,received,created_at FROM project'),
    db.prepare('SELECT id,username,name,affiliation,role,field,interests,career,hobbies,goal,project_id,created_at FROM person'),
    db.prepare('SELECT * FROM trade ORDER BY created_at'),
    db.prepare('SELECT * FROM talk_note ORDER BY created_at'),
  ]);
  return { exported_at: new Date().toISOString(), event: event.results[0], projects: projects.results, people: people.results, trades: trades.results, talk_notes: notes.results };
}
