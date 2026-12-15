// 數學講解室 actions: persistence (chats / courses / meta / weak cards)
// plus background generation jobs. Generation is NOT bound to the open
// screen: submitJob persists the user's message + attachments and enqueues
// a job row, a detached background task (ctx.agent.spawnTask) calls runJob,
// and runJob runs the model server-side and writes the result into the
// chat body in the database. Leaving the screen, switching chats, or
// closing the app never cancels a job; returning just reads the state.
// Jobs in the same queue (one chat / one course notation) run in enqueue
// order; different queues run in parallel. A failed job blocks its queue
// until retried or dismissed, so message order can never scramble.
import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";
import * as schema from "./schema";

const chatSummary = z.object({
  id: z.string(),
  title: z.string(),
  updated: z.number(),
});
const courseRow = z.object({
  id: z.string(),
  name: z.string(),
  notation: z.string(),
});
const jobShape = z.object({
  id: z.number(),
  kind: z.string(),
  status: z.string(),
  chatId: z.string().nullable(),
  error: z.string(),
  cancelRequested: z.boolean(),
  updated: z.number(),
  taskId: z.string(),
});
const msgShape = z.object({
  r: z.string().max(4),
  c: z.string().max(200000),
  uid: z.string().max(80).optional(),
  show: z.string().max(200000).optional(),
  qt: z.string().max(500).optional(),
  img: z.boolean().optional(),
  thumbs: z.array(z.string().max(200000)).max(6).optional(),
  imgCount: z.number().optional(),
  pid: z.string().max(40).optional(),
  mode: z.string().max(20).optional(),
  kind: z.string().max(20).optional(),
  err: z.string().max(500).optional(),
  pending: z.boolean().optional(),
  done: z.boolean().optional(),
  auto: z.boolean().optional(),
  jobId: z.number().optional(),
  jobUid: z.string().max(80).optional(),
});
const imageShape = z.object({
  dataBase64: z.string().max(6000000),
  mimeType: z.string().max(40),
});

type JobRow = typeof schema.jobs.$inferSelect;
type ChatMsg = z.infer<typeof msgShape>;
interface SheetItem {
  id: string;
  text: string;
  done?: boolean;
  ans?: string;
  topic?: string;
  value?: number;
  mode?: string;
  reason?: string;
  keep?: string;
}
interface Sheet {
  items: SheetItem[];
  rules: string[];
  cur: number;
  open: boolean;
}
interface ChatBody {
  title: string;
  created: number;
  updated: number;
  course: string;
  msgs: ChatMsg[];
  sheet?: Sheet | null;
}
interface JobPayload {
  prompt?: string;
  classifyPrompt?: string;
  splitPrompt?: string;
  chatPrompt?: string;
  hard?: boolean;
  images?: { dataBase64: string; mimeType: string }[];
  msgUid?: string;
  pid?: string;
  mode?: string;
  courseId?: string;
  courseName?: string;
  meta?: {
    text?: string;
    fileNames?: string[];
    thumbs?: string[];
    imgCount?: number;
  };
}

const ACTIVE = ["queued", "running"] as const;
const BLOCKING = ["queued", "running", "error"] as const;
const RUN_TIMEOUT_MS = 20 * 60 * 1000;
const RESPAWN_AFTER_MS = 120 * 1000;
const MAX_SPAWN_ATTEMPTS = 6;

const ERR_TEXT: Record<string, string> = {
  rate_limited: "用量到上限或問得太快了，等一下再按重試。",
  image_rejected: "這張圖沒辦法讀，換一張清楚一點的 JPG 或 PNG 再送。",
  empty_completion: "這次沒有拿到回答，按重試再跑一次。",
  prompt_too_large: "內容太長了，開新對話或少附一些檔案再試。",
  upstream_error: "連線中斷了，你的輸入和附件都還在，按重試即可。",
  spawn_failed: "背景處理未能啟動，你的輸入和附件都還在，按重試即可。",
  timeout: "處理逾時未完成，你的輸入和附件都還在，按重試即可。",
};

class JobError extends Error {
  code: string;
  constructor(code: string) {
    super(ERR_TEXT[code] || ERR_TEXT.upstream_error);
    this.code = code;
  }
}

async function kvGet(ctx: Ctx, key: string): Promise<string | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.kv).where(eq(schema.kv.key, key)).limit(1);
  return rows[0]?.value ?? null;
}
async function kvSet(ctx: Ctx, key: string, value: string) {
  const db = ctx.db<typeof schema>();
  await db
    .insert(schema.kv)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.kv.key, set: { value } });
}

function parsePayload(raw: string): JobPayload {
  try {
    const p: unknown = JSON.parse(raw);
    if (p && typeof p === "object") return p as JobPayload;
  } catch {
    // fall through
  }
  return {};
}

async function loadChatBody(ctx: Ctx, chatId: string): Promise<ChatBody | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.chats).where(eq(schema.chats.id, chatId)).limit(1);
  if (!rows[0]) return null;
  try {
    const body = JSON.parse(rows[0].body) as ChatBody;
    if (!Array.isArray(body.msgs)) body.msgs = [];
    return body;
  } catch {
    return null;
  }
}

async function saveChatBody(ctx: Ctx, chatId: string, body: ChatBody) {
  const db = ctx.db<typeof schema>();
  body.updated = Date.now();
  await db
    .insert(schema.chats)
    .values({ id: chatId, title: body.title || "", updated: body.updated, body: JSON.stringify(body) })
    .onConflictDoUpdate({
      target: schema.chats.id,
      set: { title: body.title || "", updated: body.updated, body: JSON.stringify(body) },
    });
}

// Client sheet state (current problem, open/closed, per-item mode) merges
// over the server sheet without clobbering done/ans a finished job wrote.
function mergeSheet(server: Sheet | null | undefined, client: Sheet | null | undefined): Sheet | null {
  if (!client) return server ?? null;
  if (!server || !server.items?.length) return client;
  const byId = new Map(server.items.map((it) => [it.id, it]));
  const sameSet =
    client.items.length === server.items.length && client.items.every((it) => byId.has(it.id));
  if (!sameSet) return client;
  return {
    ...client,
    items: client.items.map((it) => {
      const s = byId.get(it.id);
      return { ...it, done: s?.done ?? it.done, ans: s?.ans ?? it.ans };
    }),
  };
}

function splitBars(l: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inM = false;
  for (const ch of l) {
    if (ch === "$") inM = !inM;
    if (!inM && (ch === "|" || ch === "｜")) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

// Ported from the client's parseSplit so the server can apply a finished
// triage job to the chat body without the screen being open.
function parseSplit(text: string): { items: SheetItem[]; rules: string[] } {
  const items: SheetItem[] = [];
  const tri: Record<string, Partial<SheetItem>> = {};
  const rules: string[] = [];
  let cur: SheetItem | null = null;
  let sec = "";
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*@@\s*(題號|分流|格式)\s*[:：]?\s*(.*)$/);
    if (m) {
      sec = m[1] ?? "";
      if (sec === "題號") {
        cur = { id: (m[2] ?? "").trim() || String(items.length + 1), text: "" };
        items.push(cur);
      }
      continue;
    }
    if (sec === "題號" && cur) cur.text += line + "\n";
    else if (sec === "分流" && line.includes("|")) {
      const c = splitBars(line.replace(/^\s*[-•]\s*/, "")).map((x) => x.trim());
      if (c.length >= 4 && c[0] && !/^題號$/.test(c[0])) {
        tri[c[0]] = {
          topic: c[1],
          value: parseInt(c[2] ?? "", 10) || ((c[2] ?? "").match(/⭐|★/g) || []).length,
          mode: /學生/.test(c[3] ?? "") ? "student" : /觀念/.test(c[3] ?? "") ? "concept" : "deep",
          reason: c[4] || "",
          keep: c[5] || "",
        };
      }
    } else if (sec === "格式" && line.trim()) {
      rules.push(line.replace(/^\s*[-•\d.、)]+\s*/, "").trim());
    }
  }
  items.forEach((it) => {
    it.text = it.text.trim();
    it.done = false;
    Object.assign(it, tri[it.id] || {});
  });
  return { items: items.filter((it) => it.text), rules: rules.slice(0, 8) };
}

async function runInference(
  ctx: Ctx,
  prompt: string,
  payload: JobPayload,
): Promise<string> {
  const images = (payload.images || [])
    .filter((i) => i.mimeType === "image/jpeg" || i.mimeType === "image/png")
    .map((i) => ({ dataBase64: i.dataBase64, mimeType: i.mimeType as "image/jpeg" | "image/png" }));
  const full = payload.hard
    ? prompt +
      "\n\n（難題模式：這題比較難。動筆前先在心裡把整條推導走一遍，檢查每個等號的正負號、係數與指標；步驟拆得比平常更細，能附驗行的步驟都附驗行。）"
    : prompt;
  try {
    const { text } = await ctx.inference.complete(full.slice(0, 500000), {
      schema: z.object({ text: z.string() }),
      timeout_secs: 600,
      ...(images.length ? { images } : {}),
    });
    if (!text.trim()) throw new JobError("empty_completion");
    return text;
  } catch (e) {
    if (e instanceof JobError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    throw new JobError(
      /too large|too long|413/i.test(msg)
        ? "prompt_too_large"
        : /rate|429|quota/i.test(msg)
          ? "rate_limited"
          : /image/i.test(msg)
            ? "image_rejected"
            : "upstream_error",
    );
  }
}

// Writes a finished job's outcome into the chat body (or course notation).
// outcome: { text } on success, { errText } on error/cancel.
async function applyOutcome(
  ctx: Ctx,
  job: JobRow,
  payload: JobPayload,
  outcome: { text?: string; errText?: string; asSplit?: boolean },
) {
  if (job.kind === "notation") {
    if (outcome.text && payload.courseId) {
      const db = ctx.db<typeof schema>();
      const notation = outcome.text.trim().slice(0, 4000);
      const updated = Date.now();
      await db
        .insert(schema.courses)
        .values({ id: payload.courseId, name: payload.courseName || "課程", notation, updated })
        .onConflictDoUpdate({
          target: schema.courses.id,
          set: { notation, updated },
        });
    }
    return;
  }
  if (!job.chatId) return;
  const body = await loadChatBody(ctx, job.chatId);
  if (!body) return; // chat was deleted; discard
  const msg = body.msgs.find((m) => m.jobUid && m.jobUid === payload.msgUid);
  if (!msg) return;
  msg.jobId = job.id;
  msg.pending = false;
  msg.done = true;
  if (outcome.errText) {
    msg.c = msg.c && msg.c.trim() ? msg.c : " ";
    msg.err = outcome.errText;
  } else if (outcome.asSplit) {
    const sp = parseSplit(outcome.text || "");
    if (!sp.items.length) throw new JobError("empty_completion");
    body.sheet = { items: sp.items, rules: sp.rules, cur: -1, open: true };
    msg.kind = "split";
    msg.auto = true;
    delete msg.err;
    msg.c = `@@回答\n看起來是一份有 ${sp.items.length} 題的題目卷，評估放在上面的清單。每題可以換講法，按「開始講」就從那題講起。`;
  } else {
    delete msg.err;
    msg.c = outcome.text || " ";
    if (job.kind === "decide") msg.auto = true;
    const pid = payload.pid || msg.pid;
    if (pid && body.sheet && msg.kind !== "pre") {
      const item = body.sheet.items.find((x) => x.id === pid);
      const ans = (outcome.text || "").match(/@@答案\s*\n([\s\S]*?)(?=\n@@|$)/);
      if (item && ans?.[1]) {
        item.done = true;
        item.ans = ans[1].replace(/\s+/g, " ").slice(0, 300);
      }
    }
  }
  await saveChatBody(ctx, job.chatId, body);
}

async function loadJob(ctx: Ctx, jobId: number): Promise<JobRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.jobs).where(eq(schema.jobs.id, jobId)).limit(1);
  return rows[0] ?? null;
}

async function isQueueHead(ctx: Ctx, job: JobRow): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const blockers = await db
    .select({ id: schema.jobs.id })
    .from(schema.jobs)
    .where(
      and(
        eq(schema.jobs.queueKey, job.queueKey),
        lt(schema.jobs.id, job.id),
        inArray(schema.jobs.status, [...BLOCKING]),
      ),
    )
    .limit(1);
  return blockers.length === 0;
}

async function spawnRunner(ctx: Ctx, job: JobRow, onFailure: "error" | "leaveQueued"): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const claimed = await db
    .update(schema.jobs)
    .set({ lastSpawnAt: now, spawnAttempts: job.spawnAttempts + 1, updated: now })
    .where(and(eq(schema.jobs.id, job.id), eq(schema.jobs.status, "queued")))
    .returning();
  if (!claimed[0]) return false;
  const spawned = await ctx.agent.spawnTask(
    `請立即呼叫數學講解室的 runJob action，參數為 {"jobId": ${job.id}}，只呼叫這一次。這個 action 會在伺服器端完成背景生成並把結果寫入資料庫；不要做其他事、不要讀寫其他內容、不要改寫任何文字。action 回傳後，簡短回報該 job 的 status 即可。`,
    {
      expectsAction: "runJob",
      dedupeKey: `math-tutor-job-${job.id}-${claimed[0].spawnAttempts}`,
      allowParallel: true,
    },
  );
  if (spawned.ok) {
    await db.update(schema.jobs).set({ taskId: spawned.taskId }).where(eq(schema.jobs.id, job.id));
    return true;
  }
  await db
    .update(schema.jobs)
    .set({ taskId: `spawn-error: ${spawned.error}`.slice(0, 200) })
    .where(eq(schema.jobs.id, job.id));
  if (onFailure === "error") {
    const failed = await db
      .update(schema.jobs)
      .set({ status: "error", error: ERR_TEXT.spawn_failed, updated: Date.now() })
      .where(and(eq(schema.jobs.id, job.id), eq(schema.jobs.status, "queued")))
      .returning();
    if (failed[0]) {
      await applyOutcome(ctx, failed[0], parsePayload(failed[0].payload), {
        errText: ERR_TEXT.spawn_failed,
      }).catch(() => {});
    }
    ctx.invalidateQueries();
  }
  return false;
}

async function advanceQueue(ctx: Ctx, queueKey: string) {
  const db = ctx.db<typeof schema>();
  const queued = await db
    .select()
    .from(schema.jobs)
    .where(and(eq(schema.jobs.queueKey, queueKey), eq(schema.jobs.status, "queued")))
    .orderBy(asc(schema.jobs.id))
    .limit(1);
  const next = queued[0];
  if (!next) return;
  if (!(await isQueueHead(ctx, next))) return;
  await spawnRunner(ctx, next, "leaveQueued");
}

// Recovery on read paths: a queued head job whose runner never arrived is
// respawned; a running job past its timeout becomes an error (retryable).
async function recoverJobs(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const active = await db
    .select()
    .from(schema.jobs)
    .where(inArray(schema.jobs.status, [...ACTIVE]))
    .orderBy(asc(schema.jobs.id));
  for (const job of active) {
    if (job.status === "running") {
      if (now - job.updated > RUN_TIMEOUT_MS) {
        const cancelled = job.cancelRequested === 1;
        const updated = await db
          .update(schema.jobs)
          .set({
            status: cancelled ? "cancelled" : "error",
            error: cancelled ? "" : ERR_TEXT.timeout,
            leaseToken: "",
            updated: now,
          })
          .where(
            and(
              eq(schema.jobs.id, job.id),
              eq(schema.jobs.status, "running"),
              eq(schema.jobs.leaseToken, job.leaseToken),
            ),
          )
          .returning();
        if (updated[0]) {
          await applyOutcome(ctx, updated[0], parsePayload(job.payload), {
            errText: cancelled ? "已停止。" : ERR_TEXT.timeout,
          }).catch(() => {});
          if (cancelled) await advanceQueue(ctx, job.queueKey);
        }
      }
      continue;
    }
    if (!(await isQueueHead(ctx, job))) continue;
    if (now - job.lastSpawnAt < RESPAWN_AFTER_MS) continue;
    if (job.spawnAttempts >= MAX_SPAWN_ATTEMPTS) {
      const failed = await db
        .update(schema.jobs)
        .set({ status: "error", error: ERR_TEXT.spawn_failed, updated: now })
        .where(and(eq(schema.jobs.id, job.id), eq(schema.jobs.status, "queued")))
        .returning();
      if (failed[0]) {
        await applyOutcome(ctx, failed[0], parsePayload(job.payload), {
          errText: ERR_TEXT.spawn_failed,
        }).catch(() => {});
      }
      continue;
    }
    await spawnRunner(ctx, job, "leaveQueued");
  }
}

async function executeJob(ctx: Ctx, job: JobRow, payload: JobPayload) {
  if (job.kind === "notation") {
    const text = await runInference(ctx, payload.prompt || "", payload);
    return { text, asSplit: false };
  }
  if (job.kind === "split") {
    const text = await runInference(ctx, payload.splitPrompt || payload.prompt || "", payload);
    return { text, asSplit: true };
  }
  if (job.kind === "decide") {
    let multi = false;
    if (payload.classifyPrompt) {
      const verdict = await runInference(ctx, payload.classifyPrompt, payload);
      multi = /多題/.test(verdict);
    }
    if (multi) {
      const text = await runInference(ctx, payload.splitPrompt || "", payload);
      return { text, asSplit: true };
    }
    const text = await runInference(ctx, payload.chatPrompt || payload.prompt || "", payload);
    return { text, asSplit: false };
  }
  const text = await runInference(ctx, payload.chatPrompt || payload.prompt || "", payload);
  return { text, asSplit: false };
}

async function runJobInternal(ctx: Ctx, jobId: number): Promise<JobRow> {
  const db = ctx.db<typeof schema>();
  await recoverJobs(ctx);
  const job = await loadJob(ctx, jobId);
  if (!job) throw new Error("找不到這個生成工作。");
  if (job.status !== "queued") return job;
  if (!(await isQueueHead(ctx, job))) return job;
  const leaseToken = `${Date.now()}-${Math.random().toString(36).slice(2)}-${job.id}`;
  const claimed = await db
    .update(schema.jobs)
    .set({ status: "running", leaseToken, error: "", updated: Date.now() })
    .where(and(eq(schema.jobs.id, job.id), eq(schema.jobs.status, "queued")))
    .returning();
  if (!claimed[0]) return (await loadJob(ctx, jobId)) ?? job;
  ctx.invalidateQueries();
  const payload = parsePayload(job.payload);
  // Store gate: only write the result if this runner still owns the job
  // and it was not cancelled meanwhile.
  const stillMine = async () => {
    const cur = await loadJob(ctx, job.id);
    return !!cur && cur.status === "running" && cur.leaseToken === leaseToken && cur.cancelRequested === 0;
  };
  try {
    const outcome = await executeJob(ctx, job, payload);
    if (!(await stillMine())) return (await loadJob(ctx, jobId)) ?? job;
    await applyOutcome(ctx, job, payload, outcome);
    await db
      .update(schema.jobs)
      .set({ status: "done", leaseToken: "", error: "", updated: Date.now() })
      .where(
        and(
          eq(schema.jobs.id, job.id),
          eq(schema.jobs.status, "running"),
          eq(schema.jobs.leaseToken, leaseToken),
        ),
      );
    ctx.invalidateQueries();
    await advanceQueue(ctx, job.queueKey);
  } catch (e) {
    if (!(await stillMine())) return (await loadJob(ctx, jobId)) ?? job;
    const errText = e instanceof JobError ? e.message : ERR_TEXT.upstream_error;
    await applyOutcome(ctx, job, payload, { errText }).catch(() => {});
    await db
      .update(schema.jobs)
      .set({ status: "error", leaseToken: "", error: errText, updated: Date.now() })
      .where(
        and(
          eq(schema.jobs.id, job.id),
          eq(schema.jobs.status, "running"),
          eq(schema.jobs.leaseToken, leaseToken),
        ),
      );
    ctx.invalidateQueries();
    // Error blocks the queue until retry/dismiss (order preservation).
  }
  return (await loadJob(ctx, jobId)) ?? job;
}

function toJobShape(row: JobRow) {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    chatId: row.chatId,
    error: row.error,
    cancelRequested: row.cancelRequested === 1,
    updated: row.updated,
    taskId: row.taskId,
  };
}

async function recentJobs(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.jobs)
    .orderBy(desc(schema.jobs.id))
    .limit(120);
  return rows.map(toJobShape);
}

export const Actions = {
  getState: defineAction({
    description:
      "Loads everything the page needs at startup: saved chat list, course notation tables, research profile, last course, last-open chat, review-card state, and background job statuses (also respawns any lost job runner).",
    request: z.object({}),
    response: z.object({
      chats: z.array(chatSummary),
      courses: z.array(courseRow),
      profile: z.string().nullable(),
      lastCourse: z.string(),
      lastChat: z.string(),
      weak: z.string().nullable(),
      jobs: z.array(jobShape),
    }),
    async handler(ctx) {
      await recoverJobs(ctx);
      const db = ctx.db<typeof schema>();
      const chatRows = await db
        .select({ id: schema.chats.id, title: schema.chats.title, updated: schema.chats.updated })
        .from(schema.chats)
        .orderBy(desc(schema.chats.updated))
        .limit(200);
      const courseRows = await db
        .select({ id: schema.courses.id, name: schema.courses.name, notation: schema.courses.notation })
        .from(schema.courses)
        .orderBy(schema.courses.updated);
      const metaRaw = await kvGet(ctx, "meta");
      let profile: string | null = null;
      let lastCourse = "";
      let lastChat = "";
      if (metaRaw) {
        try {
          const meta = JSON.parse(metaRaw) as { profile?: unknown; lastCourse?: unknown; lastChat?: unknown };
          if (typeof meta.profile === "string") profile = meta.profile;
          if (typeof meta.lastCourse === "string") lastCourse = meta.lastCourse;
          if (typeof meta.lastChat === "string") lastChat = meta.lastChat;
        } catch {
          // Corrupt meta reads as unset; the client falls back to defaults.
        }
      }
      return {
        chats: chatRows,
        courses: courseRows,
        profile,
        lastCourse,
        lastChat,
        weak: await kvGet(ctx, "weak"),
        jobs: await recentJobs(ctx),
      };
    },
  }),

  getJobs: defineAction({
    description:
      "Returns recent background job statuses for polling (processing / done / failed per chat), respawning any lost runner first.",
    request: z.object({}),
    response: z.object({ jobs: z.array(jobShape) }),
    async handler(ctx) {
      await recoverJobs(ctx);
      return { jobs: await recentJobs(ctx) };
    },
  }),

  getChat: defineAction({
    description: "Returns one saved conversation's full JSON body, or null when it does not exist.",
    request: z.object({ id: z.string().min(1).max(80) }),
    response: z.object({ body: z.string().nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.chats).where(eq(schema.chats.id, args.id)).limit(1);
      return { body: rows[0]?.body ?? null };
    },
  }),

  saveChat: defineAction({
    description: "Saves (insert or update) one conversation with its title and full JSON body.",
    request: z.object({
      id: z.string().min(1).max(80),
      title: z.string().max(200),
      updated: z.number(),
      body: z.string().max(600000),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.chats)
        .values({ id: args.id, title: args.title, updated: args.updated, body: args.body })
        .onConflictDoUpdate({
          target: schema.chats.id,
          set: { title: args.title, updated: args.updated, body: args.body },
        });
      return { ok: true };
    },
  }),

  patchChat: defineAction({
    description:
      "Merges local chat metadata (title, course, problem-sheet state) into the stored conversation without touching its messages, so a background result is never overwritten by a stale screen.",
    request: z.object({
      id: z.string().min(1).max(80),
      title: z.string().max(200).optional(),
      course: z.string().max(80).optional(),
      sheetJson: z.string().max(200000).nullable().optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const body = await loadChatBody(ctx, args.id);
      if (!body) return { ok: false };
      if (args.title !== undefined && args.title) body.title = args.title;
      if (args.course !== undefined) body.course = args.course;
      if (args.sheetJson !== undefined) {
        let clientSheet: Sheet | null = null;
        if (args.sheetJson) {
          try {
            clientSheet = JSON.parse(args.sheetJson) as Sheet;
          } catch {
            clientSheet = null;
          }
        }
        body.sheet = mergeSheet(body.sheet, clientSheet);
      }
      await saveChatBody(ctx, args.id, body);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteChat: defineAction({
    description: "Deletes one saved conversation and cancels its background jobs.",
    request: z.object({ id: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.jobs)
        .set({ status: "cancelled", cancelRequested: 1, leaseToken: "", updated: Date.now() })
        .where(
          and(
            eq(schema.jobs.chatId, args.id),
            inArray(schema.jobs.status, [...BLOCKING]),
          ),
        );
      await db.delete(schema.chats).where(eq(schema.chats.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveMeta: defineAction({
    description: "Saves the research profile, last-used course, and last-open chat.",
    request: z.object({
      profile: z.string().max(1000).nullable(),
      lastCourse: z.string().max(80),
      lastChat: z.string().max(80).optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      let lastChat = args.lastChat;
      if (lastChat === undefined) {
        const raw = await kvGet(ctx, "meta");
        try {
          const meta = raw ? (JSON.parse(raw) as { lastChat?: unknown }) : {};
          lastChat = typeof meta.lastChat === "string" ? meta.lastChat : "";
        } catch {
          lastChat = "";
        }
      }
      await kvSet(
        ctx,
        "meta",
        JSON.stringify({ profile: args.profile, lastCourse: args.lastCourse, lastChat }),
      );
      return { ok: true };
    },
  }),

  saveCourse: defineAction({
    description: "Saves (insert or update) one course's notation table.",
    request: z.object({
      id: z.string().min(1).max(80),
      name: z.string().min(1).max(80),
      notation: z.string().max(8000),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const updated = Date.now();
      await db
        .insert(schema.courses)
        .values({ id: args.id, name: args.name, notation: args.notation, updated })
        .onConflictDoUpdate({
          target: schema.courses.id,
          set: { name: args.name, notation: args.notation, updated },
        });
      return { ok: true };
    },
  }),

  deleteCourse: defineAction({
    description: "Deletes one course's notation table.",
    request: z.object({ id: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.courses).where(eq(schema.courses.id, args.id));
      return { ok: true };
    },
  }),

  saveWeak: defineAction({
    description: "Saves review-card state (weak step-type counts and cards) as JSON.",
    request: z.object({ weak: z.string().max(300000) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await kvSet(ctx, "weak", args.weak);
      return { ok: true };
    },
  }),

  submitJob: defineAction({
    description:
      "Persists the user's message and attachments immediately and enqueues a background generation job (chat answer, problem-sheet triage, classify-then-answer, or notation整理）; returns at once, generation continues even if the screen closes.",
    request: z.object({
      kind: z.enum(["chat", "split", "decide", "notation"]),
      chat: z
        .object({
          id: z.string().min(1).max(80),
          title: z.string().max(200),
          created: z.number(),
          course: z.string().max(80),
          sheetJson: z.string().max(200000).nullable().optional(),
        })
        .nullable(),
      appendMsgs: z.array(msgShape).max(4),
      prompt: z.string().max(500000).optional(),
      classifyPrompt: z.string().max(500000).optional(),
      splitPrompt: z.string().max(500000).optional(),
      chatPrompt: z.string().max(500000).optional(),
      hard: z.boolean().default(false),
      images: z.array(imageShape).max(8).default([]),
      msgUid: z.string().max(80).optional(),
      pid: z.string().max(40).optional(),
      mode: z.string().max(20).optional(),
      courseId: z.string().max(80).optional(),
      courseName: z.string().max(80).optional(),
      metaJson: z.string().max(200000).optional(),
    }),
    response: z.object({ jobId: z.number(), status: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const queueKey = args.chat ? `chat:${args.chat.id}` : `notation:${args.courseId || ""}`;
      let meta: JobPayload["meta"];
      if (args.metaJson) {
        try {
          meta = JSON.parse(args.metaJson) as JobPayload["meta"];
        } catch {
          meta = undefined;
        }
      }
      const payload: JobPayload = {
        prompt: args.prompt,
        classifyPrompt: args.classifyPrompt,
        splitPrompt: args.splitPrompt,
        chatPrompt: args.chatPrompt,
        hard: args.hard,
        images: args.images,
        msgUid: args.msgUid,
        pid: args.pid,
        mode: args.mode,
        courseId: args.courseId,
        courseName: args.courseName,
        meta,
      };
      const now = Date.now();
      const inserted = await db
        .insert(schema.jobs)
        .values({
          kind: args.kind,
          status: "queued",
          queueKey,
          chatId: args.chat?.id ?? null,
          payload: JSON.stringify(payload),
          created: now,
          updated: now,
        })
        .returning();
      const job = inserted[0];
      if (!job) throw new Error("建立背景工作失敗，請再試一次。");
      if (args.chat) {
        let body = await loadChatBody(ctx, args.chat.id);
        if (!body) {
          body = {
            title: args.chat.title,
            created: args.chat.created,
            updated: now,
            course: args.chat.course,
            msgs: [],
            sheet: null,
          };
        }
        if (args.chat.title) body.title = args.chat.title;
        body.course = args.chat.course;
        if (args.chat.sheetJson !== undefined) {
          let clientSheet: Sheet | null = null;
          if (args.chat.sheetJson) {
            try {
              clientSheet = JSON.parse(args.chat.sheetJson) as Sheet;
            } catch {
              clientSheet = null;
            }
          }
          body.sheet = mergeSheet(body.sheet, clientSheet);
        }
        for (const m of args.appendMsgs) {
          const dupe =
            (m.uid && body.msgs.some((x) => x.uid === m.uid)) ||
            (m.jobUid && body.msgs.some((x) => x.jobUid === m.jobUid));
          if (dupe) continue;
          body.msgs.push(m.jobUid ? { ...m, jobId: job.id } : m);
        }
        await saveChatBody(ctx, args.chat.id, body);
      }
      ctx.invalidateQueries();
      if (await isQueueHead(ctx, job)) {
        await spawnRunner(ctx, job, "leaveQueued");
      }
      const fresh = await loadJob(ctx, job.id);
      return { jobId: job.id, status: fresh?.status ?? "queued" };
    },
  }),

  runJob: defineAction({
    description:
      "Executes one queued background generation job (called by the background task; duplicate calls are safe, only the lease holder generates) and writes the result into the database.",
    request: z.object({ jobId: z.number().int().positive() }),
    response: z.object({ job: jobShape }),
    async handler(ctx, args) {
      const job = await runJobInternal(ctx, args.jobId);
      return { job: toJobShape(job) };
    },
  }),

  cancelJob: defineAction({
    description:
      "Cancels a queued/running background job (or dismisses a failed one so its queue can proceed); the user's message and attachments stay in the chat and the job can still be retried.",
    request: z.object({ jobId: z.number().int().positive() }),
    response: z.object({ job: jobShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const job = await loadJob(ctx, args.jobId);
      if (!job) throw new Error("找不到這個生成工作。");
      if (job.status === "done" || job.status === "cancelled") return { job: toJobShape(job) };
      const wasError = job.status === "error";
      const updated = await db
        .update(schema.jobs)
        .set({ status: "cancelled", cancelRequested: 1, leaseToken: "", updated: Date.now() })
        .where(eq(schema.jobs.id, job.id))
        .returning();
      const row = updated[0] ?? job;
      if (!wasError) {
        await applyOutcome(ctx, row, parsePayload(job.payload), { errText: "已停止。" }).catch(
          () => {},
        );
      }
      ctx.invalidateQueries();
      await advanceQueue(ctx, job.queueKey);
      return { job: toJobShape(row) };
    },
  }),

  retryJob: defineAction({
    description:
      "Retries a failed or cancelled background job with the original input and attachments (no re-upload needed), requeueing it in its chat's order.",
    request: z.object({ jobId: z.number().int().positive() }),
    response: z.object({ job: jobShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const job = await loadJob(ctx, args.jobId);
      if (!job) throw new Error("找不到這個生成工作。");
      if (job.status !== "error" && job.status !== "cancelled") {
        return { job: toJobShape(job) };
      }
      const payload = parsePayload(job.payload);
      // Reset the pending slot in the chat body.
      if (job.chatId && payload.msgUid) {
        const body = await loadChatBody(ctx, job.chatId);
        const msg = body?.msgs.find((m) => m.jobUid === payload.msgUid);
        if (body && msg) {
          msg.pending = true;
          msg.done = false;
          msg.c = "";
          delete msg.err;
          msg.jobId = job.id;
          await saveChatBody(ctx, job.chatId, body);
        }
      }
      const updated = await db
        .update(schema.jobs)
        .set({
          status: "queued",
          error: "",
          cancelRequested: 0,
          leaseToken: "",
          spawnAttempts: 0,
          lastSpawnAt: 0,
          updated: Date.now(),
        })
        .where(eq(schema.jobs.id, job.id))
        .returning();
      const row = updated[0] ?? job;
      ctx.invalidateQueries();
      if (await isQueueHead(ctx, row)) {
        await spawnRunner(ctx, row, "leaveQueued");
      }
      const fresh = await loadJob(ctx, job.id);
      return { job: toJobShape(fresh ?? row) };
    },
  }),

  convertJob: defineAction({
    description:
      "Re-runs a finished auto-classified submission the other way (whole sheet as one problem, or one problem as a whole sheet) as a new background job reusing the original attachments.",
    request: z.object({
      jobId: z.number().int().positive(),
      to: z.enum(["chat", "split"]),
    }),
    response: z.object({ jobId: z.number(), status: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const orig = await loadJob(ctx, args.jobId);
      if (!orig || !orig.chatId) throw new Error("找不到原本的上傳紀錄。");
      const payload = parsePayload(orig.payload);
      const msgUid = `j${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      const now = Date.now();
      const inserted = await db
        .insert(schema.jobs)
        .values({
          kind: args.to,
          status: "queued",
          queueKey: orig.queueKey,
          chatId: orig.chatId,
          payload: JSON.stringify({ ...payload, msgUid, pid: undefined }),
          created: now,
          updated: now,
        })
        .returning();
      const job = inserted[0];
      if (!job) throw new Error("建立背景工作失敗，請再試一次。");
      const body = await loadChatBody(ctx, orig.chatId);
      if (body) {
        if (args.to === "chat") body.sheet = null;
        const names = payload.meta?.fileNames?.join("、");
        body.msgs.push({
          r: "u",
          c: args.to === "chat" ? payload.meta?.text || "請講解附上的題目。" : "（上傳題目卷）",
          uid: `${msgUid}-u`,
          show:
            args.to === "chat"
              ? "只有一題，直接講"
              : `上傳題目卷：${names || "貼上的文字"}`,
          ...(payload.meta?.thumbs?.length
            ? { thumbs: payload.meta.thumbs, imgCount: payload.meta.imgCount, img: true }
            : {}),
          ...(args.to === "split" ? { kind: "split" } : {}),
        });
        body.msgs.push({
          r: "a",
          c: "",
          pending: true,
          done: false,
          auto: true,
          jobId: job.id,
          jobUid: msgUid,
          ...(args.to === "split" ? { kind: "split" } : {}),
        });
        await saveChatBody(ctx, orig.chatId, body);
      }
      ctx.invalidateQueries();
      if (await isQueueHead(ctx, job)) {
        await spawnRunner(ctx, job, "leaveQueued");
      }
      const fresh = await loadJob(ctx, job.id);
      return { jobId: job.id, status: fresh?.status ?? "queued" };
    },
  }),

  generate: defineAction({
    description:
      "Runs the model on a fully-built math-tutor prompt (rules + conversation), optionally with JPEG/PNG images of the problem; returns the raw @@-block text or an error code. (Direct call; the page itself uses background jobs.)",
    request: z.object({
      prompt: z.string().min(1).max(500000),
      images: z.array(imageShape).max(8).default([]),
      hard: z.boolean().default(false),
    }),
    response: z.object({
      text: z.string(),
      error: z.string().nullable(),
    }),
    async handler(ctx, args) {
      try {
        const text = await runInference(ctx, args.prompt, {
          hard: args.hard,
          images: args.images,
        });
        return { text, error: null };
      } catch (e) {
        return { text: "", error: e instanceof JobError ? e.code : "upstream_error" };
      }
    },
  }),
} satisfies ActionsModule;
