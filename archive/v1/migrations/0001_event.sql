CREATE TABLE event (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  phase TEXT NOT NULL,
  budget INTEGER NOT NULL,
  round_id INTEGER NOT NULL
);
INSERT INTO event VALUES (1, 'live', 10000000, 1);

CREATE TABLE club (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  code TEXT NOT NULL UNIQUE,
  introduction TEXT NOT NULL DEFAULT '',
  rate INTEGER CHECK(rate BETWEEN 0 AND 500)
);
CREATE TABLE investment (
  ticket TEXT PRIMARY KEY,
  sender INTEGER NOT NULL REFERENCES club(id) ON DELETE CASCADE,
  recipient INTEGER NOT NULL REFERENCES club(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK(amount > 0 AND sender <> recipient)
);
CREATE INDEX investment_sender ON investment(sender);
CREATE INDEX investment_recipient ON investment(recipient);

CREATE VIEW scores AS
WITH sent AS (
  SELECT i.sender, sum(i.amount) AS principal, sum(i.amount * c.rate) / 100 AS profit
  FROM investment i JOIN club c ON c.id=i.recipient GROUP BY i.sender
), received AS (
  SELECT recipient, sum(amount) AS total FROM investment GROUP BY recipient
)
SELECT club.id, club.name, coalesce(sent.principal,0) AS principal,
       coalesce(sent.profit,0) AS profit, coalesce(received.total,0) AS received,
       event.budget + coalesce(received.total,0) - coalesce(sent.principal,0) AS assets
FROM club CROSS JOIN event
LEFT JOIN sent ON sent.sender=club.id LEFT JOIN received ON received.recipient=club.id;
