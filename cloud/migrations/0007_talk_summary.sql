-- v5: 커피챗 인정 집계를 요청마다 계산하지 않고 기록할 때 미리 계산해 저장한다(D1 읽기량 절감).
-- talk_pair: 기록이 한 건이라도 오간 두 사람(양방향 2행). q = 같은 질문을 서로 기록한 수, reached_at = q가 3이 된 시각
CREATE TABLE talk_pair (
  a INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  b INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  q INTEGER NOT NULL DEFAULT 0,
  reached_at INTEGER,
  PRIMARY KEY (a, b)
) WITHOUT ROWID;

ALTER TABLE person ADD COLUMN talk_count INTEGER NOT NULL DEFAULT 0;  -- 커피챗 인정 상대 수(q >= 3)
ALTER TABLE person ADD COLUMN talk_written INTEGER NOT NULL DEFAULT 0; -- 내가 기록한 답 수
ALTER TABLE person ADD COLUMN talk_reached INTEGER;                    -- 지금의 상대 수에 도달한 시각(순위 동점 처리)
-- 커피챗 순위: 상위 10명을 인덱스에서 바로 읽는다
CREATE INDEX person_talk_rank ON person(talk_count DESC, talk_written DESC, talk_reached, id) WHERE talk_count > 0;

-- 기존 기록으로 채우기(cloud/lib/data.mjs talkRebuildSql과 같은 계산)
INSERT INTO talk_pair (a, b, q, reached_at)
WITH touched AS (SELECT author_id AS a, subject_id AS b FROM talk_note UNION SELECT subject_id, author_id FROM talk_note),
  qf AS (SELECT x.author_id AS a, x.subject_id AS b, max(x.created_at, y.created_at) AS t FROM talk_note x
    JOIN talk_note y ON y.author_id = x.subject_id AND y.subject_id = x.author_id AND y.qid = x.qid),
  rk AS (SELECT a, b, t, row_number() OVER (PARTITION BY a, b ORDER BY t) AS rn FROM qf),
  agg AS (SELECT a, b, count(*) AS q, max(CASE WHEN rn = 3 THEN t END) AS reached_at FROM rk GROUP BY a, b)
SELECT o.a, o.b, coalesce(agg.q, 0), agg.reached_at FROM touched o LEFT JOIN agg ON agg.a = o.a AND agg.b = o.b;

UPDATE person SET
  talk_written = (SELECT count(*) FROM talk_note WHERE author_id = person.id),
  talk_count = (SELECT count(*) FROM talk_pair WHERE a = person.id AND q >= 3),
  talk_reached = (SELECT max(reached_at) FROM talk_pair WHERE a = person.id AND q >= 3);
