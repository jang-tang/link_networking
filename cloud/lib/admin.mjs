import { html, raw, won, ago } from './html.mjs';
import { board, integrity, recompute, talkRebuild, forgetBoard, revealed, talkRanking, luckyState, luckyEligible, luckyDraw, LUCKY_WINNERS, LUCKY_MIN } from './data.mjs';
import { hashPassword } from './auth.mjs';

const PHASE = { setup: '등록 중 (투자 닫힘)', live: '투자 진행 중', ended: '투자 마감' };
const REVEAL = ['발표 전', '4위 이하 공개', '3위 공개', '2위 공개', '1위 공개 (완료)'];
const TALK_REVEAL = ['발표 전', '4~10위 공개', '3위 공개', '2위 공개', '1위 공개 (완료)'];
const STAGES = [['invest', '① 프로젝트 순위'], ['talk', '② 커피챗 TOP 10'], ['lucky', '③ 럭키드로우']];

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
      LEFT JOIN project s ON s.id=t.sender JOIN project r ON r.id=t.recipient LEFT JOIN person m ON m.id=t.person_id
      ORDER BY t.created_at DESC, t.rowid DESC LIMIT 60`).all(),
    integrity(db),
  ]);
  const [talkers, lucky] = await Promise.all([talkRanking(db, 10), luckyState(db)]);
  const eligible = await luckyEligible(db, talkers.map((t) => t.id));
  const nextTalk = event.talk_reveal < 4 ? revealed(talkers, event.talk_reveal + 1).filter((t) => !revealed(talkers, event.talk_reveal).includes(t)) : [];
  const large = event.budget * 0.5;
  const minutes = [5, 10, 15, 30];
  const nextReveal = event.reveal < 4 ? revealed(data.projects, event.reveal + 1).filter((p) => !revealed(data.projects, event.reveal).includes(p)) : [];

  const control = html`<section class="admin-card"><h2>행사 진행</h2>
    <div class="kv"><span>현재 상태</span><b>${PHASE[event.phase]}${event.phase === 'live' && !event.open ? ' · 마감 시각 지남' : ''}</b></div>
    ${event.closes_at ? html`<div class="kv"><span>마감 예정</span><b data-countdown="${event.closes_at}"></b></div>` : ''}
    <div class="kv"><span>1인당 투자금</span><b>${won(event.budget)}</b></div>
    <div class="admin-actions">
    ${event.phase === 'setup' ? html`
      <form method="post" action="/admin/act" class="inline"><input type="hidden" name="do" value="budget">
        <input name="man" type="number" min="1" max="100000" value="${Math.floor(event.budget / 10000)}" aria-label="1인당 투자금(만원)"> 만원 <button class="btn small ghost">투자금 변경</button></form>
      ${act('open', '▶ 투자 시작', { cls: 'btn primary', confirm: '투자를 시작할까요? 모든 팀이 바로 투자할 수 있게 됩니다.' })}` : ''}
    ${event.phase === 'live' ? html`
      <div class="group"><span>마감 카운트다운</span>${minutes.map((m) => act('deadline', `${m}분 후`, { fields: hidden('minutes', m) }))}
        ${event.closes_at ? act('deadline', '해제', { cls: 'btn small ghost', fields: hidden('minutes', 0) }) : ''}</div>
      ${act('close', '■ 지금 투자 마감', { cls: 'btn danger', confirm: '지금 바로 투자를 마감할까요?' })}` : ''}
    ${event.phase === 'ended' ? html`
      <div class="group"><span>대형 화면</span>${STAGES.map(([key, label]) => act('stage', label, { cls: event.stage === key ? 'btn small primary' : 'btn small ghost', fields: hidden('stage', key),
        confirm: key !== 'invest' && event.stage === 'invest' && !event.talkClosed ? '커피챗·럭키드로우 화면으로 넘어가면 커피챗 기록이 마감됩니다. 계속할까요?' : '' }))}</div>
      ${event.stage === 'invest' ? html`<div class="group"><span>프로젝트 순위 · ${REVEAL[event.reveal]}</span>
        ${event.reveal < 4 ? act('reveal', `다음 공개 ▶ ${nextReveal.length ? `(${nextReveal.map((p) => p.name).join(', ')})` : ''}`, { cls: 'btn primary' }) : ''}
        ${event.reveal > 0 ? act('reveal_reset', '발표 처음으로', { cls: 'btn small ghost' }) : ''}</div>` : ''}
      ${event.stage === 'talk' ? html`<div class="group"><span>커피챗 · ${TALK_REVEAL[event.talk_reveal]}</span>
        ${event.talk_reveal < 4 ? act('talk_reveal', `다음 공개 ▶ ${nextTalk.length ? `(${nextTalk.map((t) => t.name).join(', ')})` : ''}`, { cls: 'btn primary' }) : ''}
        ${event.talk_reveal > 0 ? act('talk_reveal_reset', '발표 처음으로', { cls: 'btn small ghost' }) : ''}</div>` : ''}
      ${event.stage === 'lucky' ? html`<div class="group"><span>럭키드로우 · 당첨 ${lucky.winners.length}/${LUCKY_WINNERS} · 추첨 대상 ${eligible}명</span>
        ${lucky.winners.length < LUCKY_WINNERS ? act('lucky_draw', `추첨 ▶ ${lucky.winners.length + 1}번째`, { cls: 'btn primary', confirm: eligible ? '' : '추첨 대상이 없습니다.' }) : ''}
        ${lucky.winners.length ? act('lucky_skip', '마지막 당첨 취소 (불참 · 재추첨)', { cls: 'btn small ghost', confirm: '마지막 당첨자를 취소할까요? 이 사람은 다시 뽑히지 않습니다.' }) : ''}
        ${act('lucky_reset', '추첨 기록 초기화', { cls: 'btn small ghost', confirm: '추첨 기록을 모두 지울까요? (리허설용)' })}</div>
        ${lucky.winners.length ? html`<p class="fine">당첨: ${lucky.winners.map((w) => `${w.seq}. No.${w.lucky_no} ${w.name}`).join(' · ')}</p>` : ''}` : ''}
      ${act('reopen', '투자 다시 열기', { cls: 'btn small ghost', confirm: '마감을 취소하고 투자를 다시 열까요? 발표 단계도 처음으로 돌아갑니다.' })}` : html`<p class="fine">투자를 마감하면 결과 발표(프로젝트 → 커피챗 → 럭키드로우)를 진행할 수 있어요.</p>`}
    ${event.phase !== 'setup' ? act('visible', event.visible ? '참가자 순위 숨기기 (블라인드)' : '참가자 순위 공개', { cls: 'btn small ghost' }) : ''}
    </div>
    <p class="fine">대형 화면: <a href="/screen" target="_blank">${origin}/screen</a> · 진행 안내 슬라이드: <a href="/screen?guide=1" target="_blank">/screen?guide=1</a> · 참가자 입장: ${origin}</p></section>`;

  const stats = html`<section class="admin-card"><h2>현황</h2><div class="stats">
    <div><span>참가자</span><b>${data.stats.people}</b></div><div><span>프로젝트</span><b>${data.stats.projects}</b></div>
    <div><span>투자 횟수</span><b>${data.stats.trades}</b></div><div><span>총 투자</span><b>${won(data.stats.total)}</b></div><div><span>커피챗 기록</span><b>${data.stats.notes}</b></div></div>
    ${broken.length ? html`<p class="flash is-error">누적값 불일치 ${broken.length}건: ${broken.map((b) => b.name).join(', ')}</p>${act('recompute', '거래 기록으로 다시 계산', { cls: 'btn small' })}`
    : html`<p class="fine ok">✓ 정합성 확인: 모든 프로젝트의 받은 금액과 개인별 보낸 금액이 거래 기록과 일치하고, 투자금을 넘게 쓴 사람이 없습니다.</p>`}
    <a class="btn small ghost" href="/admin/export.json">데이터 백업 (JSON)</a></section>`;

  const rankingCard = html`<section class="admin-card"><h2>순위 (받은 투자금)</h2><ol class="admin-list">${data.projects.map((p) => html`<li>
    <span class="rank">${p.rank}</span><span class="grow"><b><a href="/projects/${p.id}">${p.name}</a></b> <small>${p.team} · 팀원 ${p.members}</small></span><b>${won(p.received)}</b>
    ${act('delete_project', '삭제', { cls: 'text-btn danger', fields: hidden('id', p.id), confirm: `${p.name} 프로젝트를 삭제할까요? 주고받은 투자도 모두 취소됩니다.` })}</li>`)}</ol></section>`;

  const talkCard = html`<section class="admin-card"><h2>커피챗 TOP 10 <small class="sub">커피챗한 사람 수</small></h2>
    <p class="fine">동점이면 기록한 답 수 → 먼저 달성한 순. ${event.talkClosed ? '커피챗 기록 마감됨(순위 고정).' : '커피챗·럭키드로우 화면으로 넘기면 커피챗 기록이 마감되어 순위가 고정됩니다.'}</p>
    <ol class="admin-list">${talkers.map((t) => html`<li><span class="rank">${t.rank}</span><span class="grow"><b>${t.name}</b> <small>${t.affiliation || ''} · 기록 ${t.written}${t.lucky_no ? ` · No.${t.lucky_no}` : ''}</small></span><b>${t.count}명</b></li>`)}</ol>
    <p class="fine">럭키드로우 번호 보유 ${lucky.holders}명(커피챗 ${LUCKY_MIN}명 이상) · TOP 10과 당첨·취소자를 뺀 추첨 대상 ${eligible}명</p></section>`;

  const tradeCard = html`<section class="admin-card"><h2>최근 투자 ${trades.results.length}</h2>
    <p class="fine">1인 투자금의 50% 이상을 한 번에 보낸 거래는 강조 표시됩니다.</p><ul class="admin-list">${trades.results.map((t) => html`<li class="${t.amount >= large ? 'is-flag' : ''}">
    <span class="grow"><b>${t.who || '(삭제된 계정)'} → ${t.recipient}</b> <small>${t.sender ? `${t.sender} 팀원 · ` : ''}${ago(t.created_at)}</small></span><b>${won(t.amount)}</b>
    ${act('cancel_trade', '취소', { cls: 'text-btn danger', fields: hidden('ticket', t.ticket), confirm: '이 투자를 취소할까요? 금액이 투자한 사람에게 돌아갑니다.' })}</li>`)}</ul></section>`;

  const peopleCard = html`<section class="admin-card"><h2>참가자 ${people.results.length}</h2>
    <input class="search" type="search" placeholder="이름·아이디 검색" data-filter=".admin-people li"><ul class="admin-list admin-people">${people.results.map((p) => html`<li data-search="${`${p.name} ${p.username} ${p.project || ''}`.toLowerCase()}">
    <span class="grow"><b>${p.name}</b> <small>@${p.username}${p.project ? ` · ${p.project}` : ''}</small></span>
    ${act('reset_pw', '비번 초기화', { cls: 'text-btn', fields: hidden('id', p.id) })}
    ${act('delete_person', '삭제', { cls: 'text-btn danger', fields: hidden('id', p.id), confirm: `${p.name} 계정을 삭제할까요?` })}</li>`)}</ul></section>`;

  const danger = html`<section class="admin-card danger-zone"><h2>초기화</h2>
    ${act('reset_trades', '투자·추첨 기록 초기화 (계정·프로젝트·커피챗 유지, 등록 단계로)', { cls: 'btn small danger', confirm: '모든 투자 기록과 럭키드로우 추첨 기록을 지우고 등록 단계로 돌아갑니다. 계속할까요?' })}
    ${act('wipe_all', '전체 데이터 삭제 (행사 종료 후 개인정보 정리)', { cls: 'btn small danger', confirm: '참가자·프로젝트·투자 데이터를 모두 삭제합니다. 되돌릴 수 없습니다. 먼저 백업하세요. 계속할까요?' })}</section>`;

  return html`<div class="section-head"><div><p class="eyebrow">ADMIN</p><h1>행사 운영</h1></div>
    <form method="post" action="/admin/logout"><button class="btn small ghost">나가기</button></form></div>
    ${notice ? html`<p class="flash" role="status">${notice}</p>` : ''}
    <div class="admin-grid" data-autorefresh="15">${control}${stats}${rankingCard}${talkCard}${tradeCard}${peopleCard}${danger}</div>`;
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
      return `1인당 투자금을 ${won(man * 10000)}으로 정했습니다.`;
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
      await run("UPDATE event SET phase='live', closes_at=NULL, reveal=0, stage='invest', talk_reveal=0 WHERE id=1 AND phase='ended'");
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
    case 'stage': {
      const stage = String(form.get('stage'));
      if (!STAGES.some(([key]) => key === stage)) throw new AdminInputError('알 수 없는 화면입니다.');
      if (event.phase !== 'ended') throw new AdminInputError('투자를 마감한 뒤 결과 발표 화면을 바꿀 수 있습니다.');
      await run('UPDATE event SET stage=? WHERE id=1', stage);
      return '';
    }
    case 'talk_reveal':
      await run("UPDATE event SET talk_reveal = min(4, talk_reveal + 1) WHERE id=1 AND phase='ended' AND stage='talk'");
      return '';
    case 'talk_reveal_reset':
      await run('UPDATE event SET talk_reveal = 0 WHERE id=1');
      return '';
    case 'lucky_draw': {
      if (event.phase !== 'ended' || event.stage !== 'lucky') throw new AdminInputError('대형 화면을 럭키드로우로 바꾼 뒤 추첨하세요.');
      const top = await talkRanking(db, 10);
      const res = await luckyDraw(db, top.map((t) => t.id));
      return res.meta.changes ? '' : '추첨할 사람이 없거나 이미 모두 뽑았습니다.';
    }
    case 'lucky_skip':
      await run('UPDATE lucky_draw SET skipped=1 WHERE seq=(SELECT max(seq) FROM lucky_draw WHERE skipped=0)');
      return '마지막 당첨을 취소했습니다. 다시 추첨하세요.';
    case 'lucky_reset':
      await run('DELETE FROM lucky_draw');
      return '추첨 기록을 초기화했습니다.';
    case 'recompute':
      await db.batch([...recompute(db), ...talkRebuild(db)]);
      return '누적 금액과 커피챗 집계를 기록으로 다시 계산했습니다.';
    case 'cancel_trade':
      await db.batch([db.prepare('DELETE FROM trade WHERE ticket=?').bind(String(form.get('ticket'))), ...recompute(db)]);
      return '투자를 취소했습니다.';
    case 'delete_project':
      await db.batch([
        db.prepare('UPDATE person SET project_id=NULL WHERE project_id=?').bind(id),
        db.prepare('DELETE FROM trade WHERE recipient=?').bind(id),
        db.prepare('UPDATE trade SET sender=NULL WHERE sender=?').bind(id),
        db.prepare('DELETE FROM project_image WHERE project_id=?').bind(id),
        db.prepare('DELETE FROM project WHERE id=?').bind(id),
        ...recompute(db),
      ]);
      return '프로젝트를 삭제했습니다.';
    case 'delete_person':
      await db.batch([db.prepare('UPDATE trade SET person_id=NULL WHERE person_id=?').bind(id),
        db.prepare('DELETE FROM talk_note WHERE author_id=?1 OR subject_id=?1').bind(id),
        db.prepare('DELETE FROM insta_share WHERE from_id=?1 OR to_id=?1').bind(id), db.prepare('DELETE FROM lucky_draw WHERE person_id=?').bind(id),
        db.prepare('DELETE FROM person WHERE id=?').bind(id), ...talkRebuild(db)]);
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
        db.prepare('DELETE FROM trade'), db.prepare('DELETE FROM lucky_draw'),
        db.prepare('UPDATE project SET sent=0, received=0'), db.prepare('UPDATE person SET sent=0'),
        db.prepare("UPDATE event SET phase='setup', closes_at=NULL, reveal=0, stage='invest', talk_reveal=0, board_visible=1, round_id=round_id+1 WHERE id=1"),
      ]);
      return '투자 기록을 초기화하고 등록 단계로 돌아갔습니다.';
    case 'wipe_all':
      await db.batch([
        db.prepare('DELETE FROM trade'), db.prepare('DELETE FROM talk_pair'), db.prepare('DELETE FROM talk_note'), db.prepare('DELETE FROM insta_share'), db.prepare('DELETE FROM lucky_draw'),
        db.prepare('UPDATE person SET project_id=NULL'),
        db.prepare('DELETE FROM project_image'), db.prepare('DELETE FROM project'), db.prepare('DELETE FROM person'),
        db.prepare("UPDATE event SET phase='setup', closes_at=NULL, reveal=0, stage='invest', talk_reveal=0, board_visible=1, round_id=round_id+1 WHERE id=1"),
      ]);
      return '모든 데이터를 삭제했습니다.';
    default:
      throw new AdminInputError('알 수 없는 요청입니다.');
  }
}

export async function exportData(db) {
  const [event, projects, people, trades, notes, shares, draws] = await db.batch([
    db.prepare('SELECT * FROM event'),
    db.prepare('SELECT id,name,team,pitch,description,link,tags,owner_id,sent,received,created_at FROM project'),
    db.prepare('SELECT id,username,name,affiliation,role,field,interests,career,hobbies,goal,instagram,project_id,sent,lucky_no,consent_at,created_at FROM person'),
    db.prepare('SELECT * FROM trade ORDER BY created_at'),
    db.prepare('SELECT * FROM talk_note ORDER BY created_at'),
    db.prepare('SELECT * FROM insta_share'), db.prepare('SELECT * FROM lucky_draw ORDER BY seq'),
  ]);
  return { exported_at: new Date().toISOString(), event: event.results[0], projects: projects.results, people: people.results, trades: trades.results, talk_notes: notes.results, insta_shares: shares.results, lucky_draws: draws.results };
}
