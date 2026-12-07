ALTER TABLE study_queue ADD COLUMN priority INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE study_queue ADD COLUMN route TEXT NOT NULL DEFAULT 'chatgpt';
