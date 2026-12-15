CREATE TABLE jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  queue_key TEXT NOT NULL,
  chat_id TEXT,
  payload TEXT NOT NULL DEFAULT '{}',
  error TEXT NOT NULL DEFAULT '',
  lease_token TEXT NOT NULL DEFAULT '',
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  spawn_attempts INTEGER NOT NULL DEFAULT 0,
  last_spawn_at INTEGER NOT NULL DEFAULT 0,
  task_id TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX jobs_queue_idx ON jobs (queue_key, status, id);
--> statement-breakpoint
CREATE INDEX jobs_chat_idx ON jobs (chat_id, status);
