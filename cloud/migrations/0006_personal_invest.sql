-- v4: 투자 단위를 팀 지갑 → 개인 지갑으로. 모든 참가자가 1인당 투자금(event.budget)을 갖고, 내 팀 프로젝트에는 투자할 수 없다.
-- 우승은 그대로 프로젝트가 받은 투자금 합계(project.received).
ALTER TABLE person ADD COLUMN sent INTEGER NOT NULL DEFAULT 0 CHECK (sent >= 0); -- 내가 보낸 투자 합계

-- trade.sender(보낸 팀)를 필수 → 선택(기록용)으로 바꾸기 위해 테이블을 새로 만들고 기존 기록을 그대로 옮긴다.
CREATE TABLE trade_v4 (
  ticket TEXT PRIMARY KEY,
  person_id INTEGER REFERENCES person(id) ON DELETE SET NULL,   -- 투자한 사람
  sender INTEGER REFERENCES project(id) ON DELETE SET NULL,     -- 투자 당시 그 사람의 팀(없으면 NULL)
  recipient INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (sender IS NULL OR sender <> recipient)
);
INSERT INTO trade_v4 (ticket, person_id, sender, recipient, amount, created_at)
  SELECT ticket, person_id, sender, recipient, amount, created_at FROM trade;
DROP TABLE trade;
ALTER TABLE trade_v4 RENAME TO trade;
CREATE INDEX trade_person ON trade(person_id);
CREATE INDEX trade_recipient ON trade(recipient);
CREATE INDEX trade_created ON trade(created_at);
UPDATE person SET sent = coalesce((SELECT sum(amount) FROM trade WHERE person_id = person.id), 0);
