CREATE TABLE paper_files (
 id TEXT PRIMARY KEY, paper TEXT NOT NULL, label TEXT NOT NULL,
 name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX paper_files_paper ON paper_files(paper);
