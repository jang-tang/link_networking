// D1 질의 모음. 투자 처리와 순위 계산의 정합성은 이 파일에서 책임진다.
export async function loadEvent(db) {
  const row = await db.prepare(`SELECT phase,budget,round_id,board_visible,closes_at,reveal,stage,talk_reveal,
    (SELECT count(*) FROM lucky_draw) AS draws FROM event WHERE id=1`).first();
  if (!row) return null;
  const now = Date.now();
  // 관리자가 정한 마감 시각이 지나면 phase가 live여도 투자는 닫힌 것으로 본다.
  const open = row.phase === 'live' && (row.closes_at === null || row.closes_at > now);
  // 커피챗 순위 발표나 럭키드로우가 시작되면 대화 기록을 닫아 순위를 고정한다.
  const talkClosed = row.phase === 'ended' && (row.stage !== 'invest' || row.talk_reveal > 0 || row.draws > 0);
  return { ...row, open, talkClosed, visible: Boolean(row.board_visible),
    key: `${row.phase}-${row.round_id}-${open ? 1 : 0}-${row.board_visible}-${row.reveal}-${row.stage}-${row.talk_reveal}-${row.draws}` };
}

// 개인 지갑: 투자 가능 금액 = 1인당 투자금 − 내가 보낸 금액
export const available = (event, person) => Math.max(0, event.budget - (person?.sent || 0));

// 여러 요청이 몰려도 D1 읽기를 줄이기 위해, 같은 isolate 안에서 2초간 보드를 재사용한다.
let boardMemo = { at: 0, data: null };
export async function board(db, fresh = false) {
  if (!fresh && boardMemo.data && Date.now() - boardMemo.at < 2000) return boardMemo.data;
  const [projects, stats, recent] = await db.batch([
    db.prepare(`SELECT p.id, p.name, p.team, p.received, p.sent, p.image_v,
      (SELECT count(*) FROM person m WHERE m.project_id=p.id) AS members FROM project p`),
    // 커피챗 기록 수는 talk_note 전체를 세지 않고 사람별 요약(talk_written)을 더한다
    db.prepare('SELECT (SELECT count(*) FROM person) AS people, (SELECT count(*) FROM project) AS projects, (SELECT coalesce(sum(talk_written),0) FROM person) AS notes, count(*) AS trades, coalesce(sum(amount),0) AS total FROM trade'),
    db.prepare(`SELECT t.amount, t.created_at, coalesce(m.name, '누군가') AS sender, r.name AS recipient FROM trade t
      LEFT JOIN person m ON m.id=t.person_id JOIN project r ON r.id=t.recipient ORDER BY t.created_at DESC, t.rowid DESC LIMIT 8`),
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

// 투자 1건 = 하나의 D1 배치(트랜잭션). 투자는 개인 지갑에서 나간다.
// 1) 투자한 사람 sent 증가: 진행 중 + 마감 전 + 잔액 충분 + 받는 프로젝트 존재 + 내 팀 프로젝트가 아님 + 같은 ticket 미처리일 때만
// 2) 1)이 반영됐을 때만 trade 기록(당시 내 팀을 sender로 남김)  3) 2)가 반영됐을 때만 받은 프로젝트 received 증가
// 받은 돈은 개인 지갑으로 들어오지 않으므로 다시 투자할 수 없다.
export async function invest(db, { ticket, personId, recipient, amount }) {
  const now = Date.now();
  await db.batch([
    db.prepare(`UPDATE person SET sent = sent + ?1
      WHERE id = ?2
        AND (project_id IS NULL OR project_id <> ?3)
        AND sent + ?1 <= (SELECT budget FROM event WHERE id = 1)
        AND EXISTS (SELECT 1 FROM event WHERE id = 1 AND phase = 'live' AND (closes_at IS NULL OR closes_at > ?4))
        AND EXISTS (SELECT 1 FROM project WHERE id = ?3)
        AND NOT EXISTS (SELECT 1 FROM trade WHERE ticket = ?5)`)
      .bind(amount, personId, recipient, now, ticket),
    db.prepare('INSERT INTO trade(ticket,person_id,sender,recipient,amount) SELECT ?1,?2,(SELECT project_id FROM person WHERE id=?2),?3,?4 WHERE changes() = 1')
      .bind(ticket, personId, recipient, amount),
    db.prepare('UPDATE project SET received = received + ?1 WHERE id = ?2 AND changes() = 1').bind(amount, recipient),
  ]);
  const saved = await db.prepare('SELECT person_id,recipient,amount FROM trade WHERE ticket=?').bind(ticket).first();
  // 같은 ticket이 이미 같은 내용으로 처리됐다면(중복 전송) 성공으로 취급한다.
  if (saved && saved.person_id === personId && saved.recipient === recipient && saved.amount === amount) {
    forgetBoard();
    return true;
  }
  throw new InvestError('투자하지 못했어요. 투자 가능 금액과 진행 상태를 확인해 주세요. 내 팀 프로젝트에는 투자할 수 없어요.');
}

// 관리자 삭제·취소 후 누적값을 거래 기록으로부터 다시 계산한다.
export const recomputeSql = [
  `UPDATE project SET sent = coalesce((SELECT sum(amount) FROM trade WHERE sender = project.id), 0),
    received = coalesce((SELECT sum(amount) FROM trade WHERE recipient = project.id), 0)`,
  'UPDATE person SET sent = coalesce((SELECT sum(amount) FROM trade WHERE person_id = person.id), 0)',
];
export const recompute = (db) => recomputeSql.map((sql) => db.prepare(sql));

export async function integrity(db) {
  const [projects, people, event] = await db.batch([
    db.prepare(`SELECT p.id, p.name, p.received, coalesce((SELECT sum(amount) FROM trade WHERE recipient=p.id),0) AS real_received FROM project p`),
    db.prepare(`SELECT m.id, m.name, m.sent, coalesce((SELECT sum(amount) FROM trade WHERE person_id=m.id),0) AS real_sent FROM person m WHERE m.sent > 0 OR EXISTS (SELECT 1 FROM trade WHERE person_id=m.id)`),
    db.prepare('SELECT budget FROM event WHERE id=1'),
  ]);
  const budget = event.results[0].budget;
  return [...projects.results.filter((r) => r.received !== r.real_received),
    ...people.results.filter((r) => r.sent !== r.real_sent || r.sent > budget).map((r) => ({ ...r, name: `${r.name}(개인)` }))];
}

export async function projectWithMembers(db, id) {
  const [project, members] = await db.batch([
    db.prepare('SELECT * FROM project WHERE id=?').bind(id),
    db.prepare('SELECT id,name,role,affiliation,interests,field FROM person WHERE project_id=? ORDER BY id').bind(id),
  ]);
  const row = project.results[0];
  return row ? { ...row, members: members.results } : null;
}

// ---------- 1:1 커피챗 기록 ----------
// 같은 질문을 두 사람이 서로 기록해야(A 폰에서 B의 답, B 폰에서 A의 답) 질문 1개로 인정한다.
// 이렇게 인정된 질문이 TALK_MIN_Q개 이상이면 커피챗 1명. (PK가 author·subject·qid라 행마다 (a,b,qid)는 하나)
// 집계는 기록할 때 그 두 사람 몫만 다시 계산해 talk_pair · person.talk_* 에 저장하고, 화면은 저장된 값만 읽는다.
// (행사 당일 화면마다 기록 전체를 자기 조인으로 다시 세서 하루 9천만 행을 읽었음)
export const TALK_MIN_Q = 3;
const MUTUAL = 'FROM talk_note x JOIN talk_note y ON y.author_id = x.subject_id AND y.subject_id = x.author_id AND y.qid = x.qid';

// a→b 한 쌍만 다시 계산(두 사람 사이 기록은 최대 질문 수×2행). ?2가 없는 사람이면 아무것도 넣지 않는다.
const pairRefresh = (db, a, b) => db.prepare(`INSERT INTO talk_pair (a, b, q, reached_at)
  SELECT ?1, ?2,
    (SELECT count(*) ${MUTUAL} WHERE x.author_id = ?1 AND x.subject_id = ?2),
    (SELECT t FROM (SELECT max(x.created_at, y.created_at) AS t ${MUTUAL} WHERE x.author_id = ?1 AND x.subject_id = ?2 ORDER BY t LIMIT 1 OFFSET ${TALK_MIN_Q - 1}))
  WHERE EXISTS (SELECT 1 FROM person WHERE id = ?1) AND EXISTS (SELECT 1 FROM person WHERE id = ?2)
  ON CONFLICT (a, b) DO UPDATE SET q = excluded.q, reached_at = excluded.reached_at`).bind(a, b);
const pairMirror = (db, a, b) => db.prepare(`INSERT INTO talk_pair (a, b, q, reached_at)
  SELECT b, a, q, reached_at FROM talk_pair WHERE a = ?1 AND b = ?2
  ON CONFLICT (a, b) DO UPDATE SET q = excluded.q, reached_at = excluded.reached_at`).bind(a, b);
const personTalkSql = `talk_count = (SELECT count(*) FROM talk_pair WHERE a = person.id AND q >= ${TALK_MIN_Q}),
  talk_reached = (SELECT max(reached_at) FROM talk_pair WHERE a = person.id AND q >= ${TALK_MIN_Q})`;

// 기록 1건 저장 뒤 같은 배치에서 실행: 쌍 집계 → 두 사람 요약 → (3명 달성 시) 럭키드로우 번호
export const talkAfterWrite = (db, author, subject) => [
  pairRefresh(db, author, subject), pairMirror(db, author, subject),
  db.prepare(`UPDATE person SET talk_written = (SELECT count(*) FROM talk_note WHERE author_id = person.id), ${personTalkSql} WHERE id = ?`).bind(author),
  db.prepare(`UPDATE person SET ${personTalkSql} WHERE id = ?`).bind(subject),
  luckyStmt(db, author), luckyStmt(db, subject),
];

// 전체 다시 계산(계정 삭제 뒤, 운영자 '다시 계산'). migrations/0007 과 같은 계산
export const talkRebuildSql = [
  'DELETE FROM talk_pair',
  `INSERT INTO talk_pair (a, b, q, reached_at)
  WITH touched AS (SELECT author_id AS a, subject_id AS b FROM talk_note UNION SELECT subject_id, author_id FROM talk_note),
    qf AS (SELECT x.author_id AS a, x.subject_id AS b, max(x.created_at, y.created_at) AS t ${MUTUAL}),
    rk AS (SELECT a, b, t, row_number() OVER (PARTITION BY a, b ORDER BY t) AS rn FROM qf),
    agg AS (SELECT a, b, count(*) AS q, max(CASE WHEN rn = ${TALK_MIN_Q} THEN t END) AS reached_at FROM rk GROUP BY a, b)
  SELECT o.a, o.b, coalesce(agg.q, 0), agg.reached_at FROM touched o LEFT JOIN agg ON agg.a = o.a AND agg.b = o.b`,
  `UPDATE person SET talk_written = (SELECT count(*) FROM talk_note WHERE author_id = person.id), ${personTalkSql}`,
];
export const talkRebuild = (db) => talkRebuildSql.map((sql) => db.prepare(sql));

// 나와 기록이 오간 사람 전체(한쪽만 기록했어도) + 서로 기록해 인정된 질문 수(q). q >= TALK_MIN_Q 이면 인정
export async function partnersOf(db, id) {
  const { results } = await db.prepare(`SELECT p.id, p.name, p.affiliation, tp.q FROM talk_pair tp JOIN person p ON p.id = tp.b
    WHERE tp.a = ? ORDER BY tp.q >= ${TALK_MIN_Q} DESC, tp.q DESC, p.name`).bind(id).all();
  return results;
}

// 커피챗 순위(상품이 걸려 있어 동점 없이 줄 세운다)
// 대화한 사람 수 → 기록한 답 수 → 그 인원을 먼저 달성한 순 → 가입 순. person_talk_rank 인덱스에서 limit행만 읽는다.
export async function talkRanking(db, limit = 10) {
  const { results } = await db.prepare(`SELECT id, name, affiliation, lucky_no, talk_count AS count, talk_written AS written FROM person
    WHERE talk_count > 0 ORDER BY talk_count DESC, talk_written DESC, talk_reached, id LIMIT ?`).bind(limit).all();
  return results.map((row, index) => ({ ...row, rank: index + 1 }));
}

// 럭키드로우: 커피챗(서로 기록한 질문 3개 이상인 상대) 3명 이상이면 번호 부여. 두 사람을 한 문장으로 갱신하면 같은 번호가 나올 수 있어 따로 실행한다.
// talk_count는 같은 배치 앞쪽(talkAfterWrite)에서 이미 갱신돼 있다.
export const LUCKY_MIN = 3;
export const luckyStmt = (db, id) => db.prepare(`UPDATE person SET lucky_no = (SELECT coalesce(max(lucky_no), 0) + 1 FROM person)
  WHERE id = ?1 AND lucky_no IS NULL AND talk_count >= ${LUCKY_MIN}`).bind(id);

export async function luckyState(db) {
  const [winners, pool] = await db.batch([
    db.prepare(`SELECT d.seq, p.id, p.name, p.affiliation, p.lucky_no FROM lucky_draw d JOIN person p ON p.id = d.person_id WHERE d.skipped = 0 ORDER BY d.seq`),
    db.prepare('SELECT count(*) AS n, coalesce(max(lucky_no), 0) AS max FROM person WHERE lucky_no IS NOT NULL'),
  ]);
  return { winners: winners.results, holders: pool.results[0].n, max: pool.results[0].max };
}

// 추첨 대상: 번호 보유 − 커피챗 TOP 10 − 이미 뽑혔거나 취소된 사람
export const LUCKY_WINNERS = 2;
const luckyPool = `FROM person WHERE lucky_no IS NOT NULL AND id NOT IN (SELECT value FROM json_each(?1)) AND id NOT IN (SELECT person_id FROM lucky_draw)`;
export async function luckyEligible(db, topIds) {
  return (await db.prepare(`SELECT count(*) AS n ${luckyPool}`).bind(JSON.stringify(topIds)).first()).n;
}
export async function luckyDraw(db, topIds) {
  return db.prepare(`INSERT INTO lucky_draw(seq, person_id)
    SELECT (SELECT coalesce(max(seq), 0) + 1 FROM lucky_draw), id ${luckyPool}
      AND (SELECT count(*) FROM lucky_draw WHERE skipped = 0) < ${LUCKY_WINNERS}
    ORDER BY random() LIMIT 1`).bind(JSON.stringify(topIds)).run();
}

// ---------- 인스타 교환 ----------
// 상태: none | sent(내가 누름) | received(상대가 누름) | done(서로 누름)
export async function instaState(db, me, other) {
  const { results } = await db.prepare('SELECT from_id FROM insta_share WHERE (from_id=?1 AND to_id=?2) OR (from_id=?2 AND to_id=?1)').bind(me, other).all();
  const sent = results.some((r) => r.from_id === me);
  const got = results.some((r) => r.from_id === other);
  return sent && got ? 'done' : sent ? 'sent' : got ? 'received' : 'none';
}

// 교환이 성립한 상대들의 id → 인스타 아이디
export async function instaExchanged(db, me) {
  const { results } = await db.prepare(`SELECT p.id, p.instagram FROM insta_share a JOIN insta_share b ON b.from_id = a.to_id AND b.to_id = a.from_id
    JOIN person p ON p.id = a.to_id WHERE a.from_id = ?`).bind(me).all();
  return new Map(results.map((r) => [r.id, r.instagram]));
}

export async function notesBetween(db, a, b) {
  const { results } = await db.prepare(`SELECT author_id, subject_id, qid, answer FROM talk_note
    WHERE (author_id=?1 AND subject_id=?2) OR (author_id=?2 AND subject_id=?1)`).bind(a, b).all();
  return results;
}
