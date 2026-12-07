CREATE TABLE study_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE study_ai_models (name TEXT PRIMARY KEY, config TEXT NOT NULL, secret TEXT);
--> statement-breakpoint
CREATE TABLE study_ai_usage (
 id TEXT PRIMARY KEY, month TEXT NOT NULL, created TEXT NOT NULL,
 provider TEXT NOT NULL, model TEXT NOT NULL, operation TEXT NOT NULL,
 reserved REAL NOT NULL, cost REAL, input INTEGER, output INTEGER, status TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX study_ai_usage_month ON study_ai_usage(month);
