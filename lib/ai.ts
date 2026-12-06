import "server-only";
import { google } from "@ai-sdk/google";
import type { TraceEvent } from "./store";

export const MODEL_ID = process.env.CASETURN_MODEL || "gemini-2.5-flash";
export const model = () => google(MODEL_ID);

export function hasKey() {
  return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}

/** Times a model call and turns it into a trace event, whether it succeeds or throws. */
export async function traced<T>(
  stage: string,
  input: unknown,
  run: () => Promise<T>,
  describe: (r: T) => Pick<TraceEvent, "output" | "tools" | "usage">,
): Promise<{ result?: T; event: TraceEvent }> {
  const start = Date.now();
  const at = new Date().toISOString();
  try {
    const result = await run();
    return { result, event: { at, stage, model: MODEL_ID, ms: Date.now() - start, ok: true, input, ...describe(result) } };
  } catch (e) {
    return { event: { at, stage, model: MODEL_ID, ms: Date.now() - start, ok: false, input, error: errorText(e) } };
  }
}

export function errorText(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (/quota|rate|429|RESOURCE_EXHAUSTED/i.test(m)) return "The free model limit was reached. Wait a minute and try again.";
  if (/api key|API_KEY|401|403/i.test(m)) return "The Gemini API key is missing or invalid.";
  return m.slice(0, 400);
}
