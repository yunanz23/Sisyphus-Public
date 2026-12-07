CREATE TABLE IF NOT EXISTS paper_listening (
 paper_id TEXT PRIMARY KEY REFERENCES study_library(id),
 audio_id TEXT NOT NULL REFERENCES study_library(id)
);
