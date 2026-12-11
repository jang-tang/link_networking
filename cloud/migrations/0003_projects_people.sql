-- v2: 동아리 단위 → 프로젝트 단위 모의투자 + 개인 계정/프로필(People)
-- 기존 club / investment / scores 는 기록 보존을 위해 그대로 둔다(더 이상 사용하지 않음).

ALTER TABLE event ADD COLUMN board_visible INTEGER NOT NULL DEFAULT 1;
ALTER TABLE event ADD COLUMN closes_at INTEGER;            -- 투자 마감 예정 시각(epoch ms), NULL = 미설정
ALTER TABLE event ADD COLUMN reveal INTEGER NOT NULL DEFAULT 0; -- 결과 발표 단계 0~4
-- 새 구조로 시작: 등록 단계(가입·프로젝트 등록 가능, 투자는 닫힘)
UPDATE event SET phase = 'setup', round_id = round_id + 1, reveal = 0, closes_at = NULL;

CREATE TABLE project (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  team TEXT NOT NULL DEFAULT '',
  pitch TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  image_v INTEGER NOT NULL DEFAULT 0,
  owner_id INTEGER,
  invite TEXT NOT NULL UNIQUE,
  sent INTEGER NOT NULL DEFAULT 0 CHECK (sent >= 0),
  received INTEGER NOT NULL DEFAULT 0 CHECK (received >= 0),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE project_image (
  project_id INTEGER PRIMARY KEY REFERENCES project(id) ON DELETE CASCADE,
  data TEXT NOT NULL
);

CREATE TABLE person (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pw TEXT NOT NULL,
  name TEXT NOT NULL,
  affiliation TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  field TEXT NOT NULL DEFAULT '',
  interests TEXT NOT NULL DEFAULT '',
  career TEXT NOT NULL DEFAULT '',
  hobbies TEXT NOT NULL DEFAULT '',
  goal TEXT NOT NULL DEFAULT '',
  project_id INTEGER REFERENCES project(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX person_project ON person(project_id);

CREATE TABLE trade (
  ticket TEXT PRIMARY KEY,
  sender INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  recipient INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  person_id INTEGER REFERENCES person(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL CHECK (amount > 0 AND sender <> recipient),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX trade_sender ON trade(sender);
CREATE INDEX trade_recipient ON trade(recipient);
CREATE INDEX trade_created ON trade(created_at);
