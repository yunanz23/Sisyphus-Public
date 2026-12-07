CREATE TABLE study_queue (
 id TEXT PRIMARY KEY, sandbox INTEGER NOT NULL DEFAULT 0,
 kind TEXT NOT NULL, prompt TEXT NOT NULL, context TEXT,
 state TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0, lease TEXT, lease_until TEXT,
 result TEXT, error TEXT
);
--> statement-breakpoint
CREATE INDEX study_queue_claim ON study_queue(sandbox,state,created);
--> statement-breakpoint
CREATE TABLE study_qa_records (
 kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL,
 PRIMARY KEY(kind,id)
);
