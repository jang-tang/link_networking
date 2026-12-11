-- v3: 인스타 교환, 럭키드로우, 개인정보 동의, 개인 교류 순위 발표
ALTER TABLE person ADD COLUMN instagram TEXT NOT NULL DEFAULT '';   -- 선택. 교환에 서로 동의한 사람에게만 보인다
ALTER TABLE person ADD COLUMN consent_at INTEGER;                   -- 개인정보 수집·이용 동의 시각(unixepoch). NULL이면 동의 화면으로
ALTER TABLE person ADD COLUMN lucky_no INTEGER;                     -- 대화한 사람 3명 이상이 되면 부여되는 럭키드로우 번호
CREATE UNIQUE INDEX person_lucky_no ON person(lucky_no) WHERE lucky_no IS NOT NULL;

-- A가 B에게 인스타 교환을 누름. 양쪽 모두 누르면(교환 성립) 서로의 인스타가 보인다.
CREATE TABLE insta_share (
  from_id INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (from_id, to_id),
  CHECK (from_id <> to_id)
);
CREATE INDEX insta_share_to ON insta_share(to_id);

-- 결과 발표: 대형 화면이 보여 줄 순서(invest 프로젝트 순위 | talk 개인 교류 순위 | lucky 럭키드로우)
ALTER TABLE event ADD COLUMN stage TEXT NOT NULL DEFAULT 'invest';
ALTER TABLE event ADD COLUMN talk_reveal INTEGER NOT NULL DEFAULT 0; -- 0 전, 1 4~10위, 2 3위, 3 2위, 4 1위

CREATE TABLE lucky_draw (
  seq INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL UNIQUE REFERENCES person(id) ON DELETE CASCADE,
  skipped INTEGER NOT NULL DEFAULT 0, -- 1: 불참 등으로 취소(재추첨 대상에서도 제외)
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
