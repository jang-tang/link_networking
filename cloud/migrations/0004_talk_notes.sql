-- 1:1 대화카드 기록: author(기록한 사람)가 subject(답한 사람)의 답을 한 줄로 남긴다.
-- 한 사람이 같은 상대·같은 질문에 남기는 기록은 하나(수정하면 덮어씀).
CREATE TABLE talk_note (
  author_id INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  qid TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (author_id, subject_id, qid),
  CHECK (author_id <> subject_id)
);
CREATE INDEX talk_note_subject ON talk_note(subject_id);
