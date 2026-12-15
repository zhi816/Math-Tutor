DROP TABLE IF EXISTS entries;
--> statement-breakpoint
DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
CREATE TABLE chats (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL,
  body TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE courses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  notation TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
