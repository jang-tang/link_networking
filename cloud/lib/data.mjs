// D1 질의 모음. 투자 처리와 순위 계산의 정합성은 이 파일에서 책임진다.
export async function loadEvent(db) {
  const row = await db.prepare('SELECT phase,budget,round_id,board_visible,closes_at,reveal FROM event WHERE id=1').first();
  if (!row) return null;
  const now = Date.now();
  // 관리자가 정한 마감 시각이 지나면 phase가 live여도 투자는 닫힌 것으로 본다.
  const open = row.phase === 'live' && (row.closes_at === null || row.closes_at > now);
  return { ...row, open, visible: Boolean(row.board_visible), key: `${row.phase}-${row.round_id}-${open ? 1 : 0}-${row.board_visible}-${row.reveal}` };
}

export const available = (event, project) => Math.max(0, event.budget - (project?.sent || 0));

// 여러 요청이 몰려도 D1 읽기를 줄이기 위해, 같은 isolate 안에서 2초간 보드를 재사용한다.
let boardMemo = { at: 0, data: null };
export async function board(db, fresh = false) {
  if (!fresh && boardMemo.data && Date.now() - boardMemo.at < 2000) return boardMemo.data;
  const [projects, stats, recent] = await db.batch([
    db.prepare(`SELECT p.id, p.name, p.team, p.received, p.sent, p.image_v,
      (SELECT count(*) FROM person m WHERE m.project_id=p.id) AS members FROM project p`),
    db.prepare('SELECT (SELECT count(*) FROM person) AS people, (SELECT count(*) FROM project) AS projects, (SELECT count(*) FROM talk_note) AS notes, count(*) AS trades, coalesce(sum(amount),0) AS total FROM trade'),
    db.prepare(`SELECT t.amount, t.created_at, s.name AS sender, r.name AS recipient FROM trade t
      JOIN project s ON s.id=t.sender JOIN project r ON r.id=t.recipient ORDER BY t.created_at DESC, t.rowid DESC LIMIT 8`),
  ]);
  const data = { projects: rank(projects.results), stats: stats.results[0], recent: recent.results };
  boardMemo = { at: Date.now(), data };
  return data;
}
export const forgetBoard = () => { boardMemo = { at: 0, data: null }; };

// 받은 투자금 기준 순위(동점은 같은 순위, 이름순 표시)
export function rank(projects) {
  const sorted = [...projects].sort((a, b) => b.received - a.received || a.name.localeCompare(b.name, 'ko'));
  let previous;
  let current = 0;
  return sorted.map((row, index) => {
    if (row.received !== previous) current = index + 1;
    previous = row.received;
    return { ...row, rank: current };
  });
}

// 결과 발표 단계별로 공개 가능한 순위만 돌려준다. 1: 4위 이하, 2: 3위, 3: 2위, 4: 1위
export function revealed(ranked, step) {
  const minRank = [Infinity, 4, 3, 2, 1][Math.min(4, Math.max(0, step))];
  return ranked.filter((row) => row.rank >= minRank);
}

export class InvestError extends Error {}

// 투자 1건 = 하나의 D1 배치(트랜잭션).
// 1) 보낸 팀 sent 증가: 진행 중 + 마감 전 + 잔액 충분 + 팀원 확인 + 같은 ticket 미처리일 때만
// 2) 1)이 반영됐을 때만 trade 기록  3) 2)가 반영됐을 때만 받은 팀 received 증가
// 받은 돈은 다시 투자할 수 없다(투자 가능 금액 = 초기 자금 - 보낸 금액). 돈을 주고받으며 불리는 루프를 막는다.
export async function invest(db, { ticket, personId, sender, recipient, amount }) {
  const now = Date.now();
  await db.batch([
    db.prepare(`UPDATE project SET sent = sent + ?1
      WHERE id = ?2 AND ?2 <> ?3
        AND sent + ?1 <= (SELECT budget FROM event WHERE id = 1)
        AND EXISTS (SELECT 1 FROM event WHERE id = 1 AND phase = 'live' AND (closes_at IS NULL OR closes_at > ?4))
        AND EXISTS (SELECT 1 FROM project WHERE id = ?3)
        AND EXISTS (SELECT 1 FROM person WHERE id = ?5 AND project_id = ?2)
        AND NOT EXISTS (SELECT 1 FROM trade WHERE ticket = ?6)`)
      .bind(amount, sender, recipient, now, personId, ticket),
    db.prepare('INSERT INTO trade(ticket,sender,recipient,person_id,amount) SELECT ?1,?2,?3,?4,?5 WHERE changes() = 1')
      .bind(ticket, sender, recipient, personId, amount),
    db.prepare('UPDATE project SET received = received + ?1 WHERE id = ?2 AND changes() = 1').bind(amount, recipient),
  ]);
  const saved = await db.prepare('SELECT sender,recipient,amount FROM trade WHERE ticket=?').bind(ticket).first();
  // 같은 ticket이 이미 같은 내용으로 처리됐다면(중복 전송) 성공으로 취급한다.
  if (saved && saved.sender === sender && saved.recipient === recipient && saved.amount === amount) {
    forgetBoard();
    return true;
  }
  throw new InvestError('투자하지 못했어요. 투자 가능 금액과 진행 상태를 확인해 주세요.');
}

// 관리자 삭제·취소 후 누적값을 거래 기록으로부터 다시 계산한다.
export const recomputeSql = `UPDATE project SET
  sent = coalesce((SELECT sum(amount) FROM trade WHERE sender = project.id), 0),
  received = coalesce((SELECT sum(amount) FROM trade WHERE recipient = project.id), 0)`;

export async function integrity(db) {
  const { results } = await db.prepare(`SELECT p.id, p.name, p.sent, p.received,
      coalesce((SELECT sum(amount) FROM trade WHERE sender=p.id),0) AS real_sent,
      coalesce((SELECT sum(amount) FROM trade WHERE recipient=p.id),0) AS real_received
    FROM project p`).all();
  const budget = (await db.prepare('SELECT budget FROM event WHERE id=1').first()).budget;
  return results.filter((r) => r.sent !== r.real_sent || r.received !== r.real_received || r.sent > budget);
}

export async function projectWithMembers(db, id) {
  const [project, members] = await db.batch([
    db.prepare('SELECT * FROM project WHERE id=?').bind(id),
    db.prepare('SELECT id,name,role,affiliation,interests,field FROM person WHERE project_id=? ORDER BY id').bind(id),
  ]);
  const row = project.results[0];
  return row ? { ...row, members: members.results } : null;
}

// ---------- 1:1 대화 기록 ----------
// 대화한 사람 수 = 어느 방향이든 기록이 오간 서로 다른 상대 수
const PAIRS = 'SELECT author_id AS id, subject_id AS partner FROM talk_note UNION SELECT subject_id, author_id FROM talk_note';

export async function partnerCounts(db) {
  const { results } = await db.prepare(`SELECT id, count(*) AS n FROM (${PAIRS}) GROUP BY id`).all();
  return Object.fromEntries(results.map((r) => [r.id, r.n]));
}

export async function partnersOf(db, id) {
  const { results } = await db.prepare(`SELECT p.id, p.name, p.affiliation FROM person p
    WHERE p.id IN (SELECT subject_id FROM talk_note WHERE author_id=?1 UNION SELECT author_id FROM talk_note WHERE subject_id=?1) ORDER BY p.name`).bind(id).all();
  return results;
}

export async function topTalkers(db, limit = 10) {
  const { results } = await db.prepare(`SELECT p.id, p.name, p.affiliation, c.n AS count FROM (SELECT id, count(*) AS n FROM (${PAIRS}) GROUP BY id) c
    JOIN person p ON p.id=c.id ORDER BY c.n DESC, p.name LIMIT ?`).bind(limit).all();
  let previous; let current = 0;
  return results.map((row, index) => {
    if (row.count !== previous) current = index + 1;
    previous = row.count;
    return { ...row, rank: current };
  });
}

export async function notesBetween(db, a, b) {
  const { results } = await db.prepare(`SELECT author_id, subject_id, qid, answer FROM talk_note
    WHERE (author_id=?1 AND subject_id=?2) OR (author_id=?2 AND subject_id=?1)`).bind(a, b).all();
  return results;
}
