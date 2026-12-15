import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per saved conversation; `body` is the whole chat JSON
// ({title, created, updated, course, msgs, sheet?}) as the client keeps it.
export const chats = sqliteTable("chats", {
  id: text("id").primaryKey(),
  title: text("title").notNull().default(""),
  updated: integer("updated").notNull(),
  body: text("body").notNull(),
});

// Per-course notation tables （講義與記號）.
export const courses = sqliteTable("courses", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  notation: text("notation").notNull().default(""),
  updated: integer("updated").notNull(),
});

// Small key/value state: meta (profile, lastCourse) and weak （複習卡）.
export const kv = sqliteTable("kv", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// Background generation jobs. Enqueueing persists the user's message and
// attachments (prompt + images in payload) and returns at once; a detached
// background task runs the model and writes the result into the chat body,
// so leaving the screen never cancels generation. Jobs sharing a queue_key
// (one chat, or one course's notation) run in enqueue order; different
// queues run in parallel.
export const jobs = sqliteTable("jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["chat", "split", "decide", "notation"] }).notNull(),
  status: text("status", {
    enum: ["queued", "running", "done", "error", "cancelled"],
  })
    .notNull()
    .default("queued"),
  queueKey: text("queue_key").notNull(),
  chatId: text("chat_id"),
  payload: text("payload").notNull().default("{}"),
  error: text("error").notNull().default(""),
  leaseToken: text("lease_token").notNull().default(""),
  cancelRequested: integer("cancel_requested").notNull().default(0),
  spawnAttempts: integer("spawn_attempts").notNull().default(0),
  lastSpawnAt: integer("last_spawn_at").notNull().default(0),
  taskId: text("task_id").notNull().default(""),
  created: integer("created").notNull(),
  updated: integer("updated").notNull(),
});
