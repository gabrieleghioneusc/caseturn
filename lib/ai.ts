import "server-only";
import { google } from "@ai-sdk/google";
import type { TraceEvent } from "./store";

/**
 * Two models, because Google's free limits are per model: the stronger one writes cases and debriefs (few calls,
 * quality matters), the lighter one runs the live interview and transcription (many calls, speed matters).
 */
export const MODELS = {
  case: process.env.CASETURN_MODEL || "gemini-3.6-flash",
  live: process.env.CASETURN_LIVE_MODEL || "gemini-3.5-flash-lite",
};
export type Role = keyof typeof MODELS;
export const model = (role: Role) => google(MODELS[role]);

/** Case writing and debriefs think "low": at the default level a case took 90s+ and a debrief timed out, and the
 *  arithmetic is checked in code anyway. A call that hangs fails after two minutes instead of forever. */
export const caseCall = () => ({
  providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" as const } } },
  abortSignal: AbortSignal.timeout(120_000),
});

export function hasKey() {
  return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}

/** Times a model call and turns it into a trace event, whether it succeeds or throws. */
export async function traced<T>(
  role: Role,
  stage: string,
  input: unknown,
  run: () => Promise<T>,
  describe: (r: T) => Pick<TraceEvent, "output" | "tools" | "usage">,
): Promise<{ result?: T; event: TraceEvent }> {
  const start = Date.now();
  const at = new Date().toISOString();
  try {
    const result = await run();
    return { result, event: { at, stage, model: MODELS[role], ms: Date.now() - start, ok: true, input, ...describe(result) } };
  } catch (e) {
    return { event: { at, stage, model: MODELS[role], ms: Date.now() - start, ok: false, input, error: errorText(e) } };
  }
}

export function errorText(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (/quota|rate|429|RESOURCE_EXHAUSTED/i.test(m)) return "The free model limit was reached. Wait a minute and try again.";
  if (/api key|API_KEY|401|403/i.test(m)) return "The Gemini API key is missing or invalid.";
  return m.slice(0, 400);
}
