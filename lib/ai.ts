import "server-only";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import type { TraceEvent } from "./store";

/**
 * Two Gemini models, because Google's free limits are per model: the stronger one writes cases and debriefs (few
 * calls, quality matters), the lighter one runs the live interview and transcription (many calls, speed matters).
 *
 * Backup: when Gemini fails in a way a retry won't fix soon (free-tier limit, outage, timeout) and OPENAI_API_KEY is
 * set, the same call is made once on OpenAI. Normal use stays free; the trace marks every call the backup served.
 */
export const MODELS = {
  case: process.env.CASETURN_MODEL || "gemini-3.6-flash",
  live: process.env.CASETURN_LIVE_MODEL || "gemini-3.5-flash-lite",
};
export const FALLBACK = {
  case: process.env.CASETURN_FALLBACK_MODEL || "gpt-5.4-mini",
  live: process.env.CASETURN_FALLBACK_MODEL || "gpt-5.4-mini",
  transcribe: process.env.CASETURN_FALLBACK_TRANSCRIBE || "gpt-4o-mini-transcribe",
};
export type Role = keyof typeof MODELS;
export type Provider = "google" | "openai";

export function hasKey() {
  return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}
const hasFallback = () => !!process.env.OPENAI_API_KEY;

/** Case writing and debriefs think "low": at the default level a case took 90s+ and a debrief timed out, and the
 *  arithmetic is checked in code anyway. (Ignored by OpenAI.) */
export const caseOptions = { providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" as const } } } };

/** How long one attempt may take before giving up (and trying the backup). */
const TIMEOUT: Record<Role, number> = { case: 90_000, live: 30_000 };

/** Options each attempt passes to the AI SDK call: its own timeout, and fewer retries when a backup is waiting. */
export type CallOptions = { abortSignal: AbortSignal; maxRetries: number };

/** Errors worth switching providers for: limits, server errors, timeouts, dropped connections. Not bad requests. */
function retryable(e: unknown): boolean {
  // The SDK wraps repeated failures in a RetryError; judge by the last underlying error.
  const last = (e as { lastError?: unknown })?.lastError;
  if (last && last !== e) return retryable(last);
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  const status = (e as { statusCode?: number })?.statusCode;
  return (!!status && (status === 429 || status >= 500)) || /quota|rate.?limit|429|exhausted|overloaded|unavailable|timeout|aborted|other side closed|ECONNRESET|fetch failed|Cannot connect/i.test(m);
}

/** Runs one model call (Gemini, then the OpenAI backup if needed), timed, as a trace event. */
export async function traced<T>(
  role: Role,
  stage: string,
  input: unknown,
  run: (model: LanguageModel, opts: CallOptions, provider: Provider) => Promise<T>,
  describe: (r: T) => Pick<TraceEvent, "output" | "tools" | "usage">,
  { fallback = true }: { fallback?: boolean } = {},
): Promise<{ result?: T; event: TraceEvent }> {
  const start = Date.now();
  const at = new Date().toISOString();
  const backup = fallback && hasFallback();
  try {
    const result = await run(google(MODELS[role]), { abortSignal: AbortSignal.timeout(TIMEOUT[role]), maxRetries: backup ? 1 : 2 }, "google");
    return { result, event: { at, stage, model: MODELS[role], ms: Date.now() - start, ok: true, input, ...describe(result) } };
  } catch (e) {
    if (!backup || !retryable(e)) return { event: { at, stage, model: MODELS[role], ms: Date.now() - start, ok: false, input, error: errorText(e) } };
    const primaryError = errorText(e);
    try {
      const result = await run(openai(FALLBACK[role]), { abortSignal: AbortSignal.timeout(TIMEOUT[role]), maxRetries: 1 }, "openai");
      return { result, event: { at, stage, model: FALLBACK[role], fallbackFrom: { model: MODELS[role], error: primaryError }, ms: Date.now() - start, ok: true, input, ...describe(result) } };
    } catch (e2) {
      return { event: { at, stage, model: FALLBACK[role], fallbackFrom: { model: MODELS[role], error: primaryError }, ms: Date.now() - start, ok: false, input, error: errorText(e2) } };
    }
  }
}

export function errorText(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (/quota|rate|429|RESOURCE_EXHAUSTED/i.test(m)) return "The free model limit was reached. Wait a minute and try again.";
  if (/api key|API_KEY|401|403|Incorrect API key/i.test(m)) return "The API key is missing or invalid.";
  if (/timeout|aborted/i.test(m)) return "The model took too long to answer. Try again.";
  return m.slice(0, 400);
}
