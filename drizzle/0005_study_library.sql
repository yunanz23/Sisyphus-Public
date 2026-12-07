CREATE TABLE IF NOT EXISTS study_library (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  extension TEXT NOT NULL,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  year INTEGER,
  size INTEGER NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS study_library_filters ON study_library(category,subject,year);
