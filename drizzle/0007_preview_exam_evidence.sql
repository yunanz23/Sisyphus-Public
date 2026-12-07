CREATE TABLE IF NOT EXISTS preview_exam_evidence (
  exam_id TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  title TEXT NOT NULL,
  jpeg BLOB NOT NULL,
  PRIMARY KEY(exam_id,sha256)
);
