import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CasePacket } from "./case";
import type { Debrief } from "./debrief";

/**
 * Sessions are JSON files in .data/sessions: one file holds the fixed case, the conversation, what's been revealed,
 * and the trace of every model call and check. Reloading the page reads the same file, so nothing drifts.
 */

export type ContextMode = "retrieval" | "full";
export type Stage = "research" | "generate" | "validate" | "repair" | "ready" | "failed";

export type TraceEvent = {
  at: string;
  stage: string;
  model?: string;
  ms?: number;
  ok: boolean;
  /** What went in: system prompt, prompt or messages. */
  input?: unknown;
  /** What came out: text, object or check results. */
  output?: unknown;
  tools?: { name: string; input: unknown; output: unknown }[];
  usage?: unknown;
  error?: string;
};

export type Turn = {
  role: "interviewer" | "candidate";
  text: string;
  at: string;
  /** Exhibits and hint this interviewer turn revealed. */
  exhibits?: string[];
  hint?: string;
};

export type Session = {
  id: string;
  createdAt: string;
  industry: string;
  contextMode: ContextMode;
  stage: Stage;
  error?: string;
  packet?: CasePacket;
  sources?: { title: string; url: string }[];
  revealed: string[];
  hintsUsed: number;
  /** Results of the interviewer's calculator: allowed numbers for the grounding check. */
  calculations: { expression: string; value: number }[];
  turns: Turn[];
  ended?: string;
  debrief?: Debrief;
  trace: TraceEvent[];
};

const DIR = path.join(process.cwd(), ".data", "sessions");
const file = (id: string) => path.join(DIR, `${id.replace(/[^a-z0-9-]/gi, "")}.json`);

export async function createSession(industry: string, contextMode: ContextMode): Promise<Session> {
  const s: Session = {
    id: randomUUID().slice(0, 8),
    createdAt: new Date().toISOString(),
    industry,
    contextMode,
    stage: "research",
    revealed: [],
    hintsUsed: 0,
    calculations: [],
    turns: [],
    trace: [],
  };
  await saveSession(s);
  return s;
}

export async function getSession(id: string): Promise<Session | null> {
  try {
    return JSON.parse(await readFile(file(id), "utf8"));
  } catch {
    return null;
  }
}

/** Atomic write: a crash mid-write never leaves half a file. */
export async function saveSession(s: Session) {
  await mkdir(DIR, { recursive: true });
  const tmp = `${file(s.id)}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(s, null, 2));
  await rename(tmp, file(s.id));
}

/** Reads, changes and saves one session. Calls for the same session run one after another. */
const queues = new Map<string, Promise<unknown>>();
export function updateSession<T>(id: string, fn: (s: Session) => T | Promise<T>): Promise<T> {
  const run = (queues.get(id) ?? Promise.resolve()).catch(() => {}).then(async () => {
    const s = await getSession(id);
    if (!s) throw new Error("Session not found");
    const out = await fn(s);
    await saveSession(s);
    return out;
  });
  queues.set(id, run);
  return run;
}

export async function listSessions(): Promise<Session[]> {
  try {
    const names = (await readdir(DIR)).filter((n) => n.endsWith(".json"));
    const all = await Promise.all(names.map((n) => getSession(n.slice(0, -5))));
    return all.filter((s): s is Session => !!s).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

/** What the browser may see. The solution, variables, unused hints and unrevealed exhibits stay on the server
 *  until the interview ends. */
export function publicView(s: Session) {
  const p = s.packet;
  const ended = !!s.ended;
  return {
    id: s.id,
    createdAt: s.createdAt,
    industry: s.industry,
    stage: s.stage,
    error: s.error,
    ended: s.ended,
    turns: s.turns,
    case: p && {
      title: p.title,
      company: p.company,
      situation: p.situation,
      question: p.question,
      exhibits: p.exhibits.filter((e) => ended || s.revealed.includes(e.id)),
      hints: p.hints.slice(0, ended ? p.hints.length : s.hintsUsed),
      realWorld: ended ? p.realWorld : [],
    },
    debrief: s.debrief,
  };
}
export type PublicSession = ReturnType<typeof publicView>;
