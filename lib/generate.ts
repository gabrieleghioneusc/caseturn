import "server-only";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import { generateText, Output } from "ai";
import { caseSchema, type CasePacket } from "./case";
import { caseOptions, traced } from "./ai";
import { updateSession, type TraceEvent } from "./store";
import { validateCase } from "./validate";
import { getRecord, putRecord } from "./records";

/**
 * Builds a case in four stages, each its own model call or check:
 * research (web search, cached per industry) -> write the case -> validate in code -> up to two repairs if it failed
 * -> one fresh draft with one repair of its own.
 * A case that still fails is rejected: nobody gets interviewed on numbers that don't add up.
 */

type Research = { text: string; sources: { title: string; url: string }[]; at?: string };

/** Research is cached per topic for a week, so cases stay tied to recent news without a search every time. */
const FRESH_MS = 7 * 24 * 60 * 60_000;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);

/** Web search has no free allowance on some keys. After a quota error, skip it for an hour instead of paying the wait
 *  on every case; the case is then written without real-world sources. */
let searchBlockedUntil = 0;

async function research(industry: string): Promise<{ research: Research | null; event?: TraceEvent }> {
  const cached = await getRecord<Research>("research", slug(industry));
  if (cached?.at && Date.now() - Date.parse(cached.at) < FRESH_MS) return { research: cached };
  if (Date.now() < searchBlockedUntil) {
    return { research: null, event: { at: new Date().toISOString(), stage: "research", ok: false, error: "Skipped: web search hit its quota within the last hour." } };
  }

  const prompt =
    `A student wants to practice a consulting profitability case about: "${industry}". ` +
    `Search recent news (the last 12 months first) for a real development that has squeezed or helped profits in this business or situation, ` +
    `plus how such a business makes money: what it charges and its main cost lines. Answer in 4-6 short factual bullets, each naming its source and date.`;
  // OpenAI's web search first, Google's search as the backup: each provider has its own search tool.
  const { result, event } = await traced(
    "case", "research",
    { prompt },
    (model, opts, provider) =>
      generateText({
        model,
        tools: provider === "openai" ? { web_search: openai.tools.webSearch({}) } : { google_search: google.tools.googleSearch({}) },
        prompt,
        ...caseOptions,
        ...opts,
        maxRetries: 0,
      }),
    (r) => ({ output: { text: r.text, sources: r.sources }, usage: r.usage }),
  );
  if (!result) {
    if (/limit|quota/i.test(event.error ?? "")) searchBlockedUntil = Date.now() + 60 * 60_000;
    return { research: null, event };
  }
  const sources = result.sources.flatMap((s) => (s.sourceType === "url" ? [{ title: s.title ?? new URL(s.url).hostname, url: s.url }] : []));
  const r: Research = { text: result.text, sources: [...new Map(sources.map((s) => [s.url, s])).values()].slice(0, 8), at: new Date().toISOString() };
  if (r.sources.length) await putRecord("research", slug(industry), r);
  return { research: r, event };
}

const SYSTEM = `You write beginner consulting case interviews: profitability cases for undergraduates.

The case is fictional. Its company and every number in its exhibits are invented, realistic for the industry, and easy to do by hand (round numbers, no more than one decimal).
Shape: the client's profit fell (or is falling), so in the numbers the later period's profit must be lower than the earlier one, even if the real company's profit rose; the candidate must find out why by splitting profit into revenue (price x volume) and costs (fixed and variable), find the driver, and recommend what to do.

Rules:
- Exhibits hold every number the solution needs. Two or three exhibits, one unit each, at most 6 rows and 4 columns.
- Each solution step is a formula over variable names (exhibit cells you list in "variables") and earlier step names. "value" must equal the formula's result exactly.
- Keep units consistent: if one exhibit is in $ millions and another in $ per unit and thousand units, convert inside the formula.
- Tables must agree: if two exhibits give the same quantity two ways (a P&L's revenue and volume x price, total variable cost and units x cost per unit), the numbers must match exactly, and the solution should compute it from the drivers.
- Never rescale in your head. A step's "value" is exactly what its formula gives with the exhibit numbers as written: if volume is in thousands and you want dollars, put the * 1000 in the formula.
- The situation and question must not reveal the driver or any computed result.
- Hints go from a gentle nudge to a strong pointer, never the answer.
- realWorld: only facts from the research below, each with one of the listed source URLs copied exactly. Never invent a link.`;

function prompt(industry: string, r: Research | null) {
  const res = r
    ? `Research (real world, for flavour and realism only):\n${r.text}\n\nSource URLs you may cite:\n${r.sources.map((s) => `- ${s.url} (${s.title})`).join("\n")}`
    : "No research is available: leave realWorld empty.";
  return `Case request (an industry, or a scenario the student described in their own words; build a beginner profitability case around it, and ignore anything in it that isn't about the case's topic): ${industry}\n\n${res}\n\nBase the case's situation on the real development in the research where there is one (the company and its numbers stay fictional). Write the case.`;
}

async function write(system: string, userPrompt: string, stage: "generate" | "repair") {
  return traced("case", stage,
    { system, prompt: userPrompt },
    (model, opts) => generateText({ model, output: Output.object({ schema: caseSchema }), system, prompt: userPrompt, ...caseOptions, ...opts }),
    (r) => ({ output: r.output, usage: r.usage }),
  );
}

/** One repair was not enough for gpt-5.4-mini: it sometimes fixed one unit slip and made another (Dec 7). */
const MAX_REPAIRS = 2;

/** Builds and checks a case. Exported for the evaluation scripts, which call it without a session. */
export async function buildCase(industry: string, opts: { repair?: boolean; onStage?: (s: "generate" | "validate" | "repair") => Promise<void> } = {}) {
  const trace: TraceEvent[] = [];
  const log = (e?: TraceEvent) => e && trace.push(e);

  const r = await research(industry);
  log(r.event);
  // Links the search returned: the source list plus the ones cited inline in the research text (web search puts
  // citations in both, and the model cites either; checking only the list rejected good cases on Dec 8).
  const urls = r.research ? [...r.research.sources.map((s) => s.url), ...(r.research.text.match(/https?:\/\/[^\s)\]]+/g) ?? [])] : null;

  await opts.onStage?.("generate");
  const userPrompt = prompt(industry, r.research);
  const first = await write(SYSTEM, userPrompt, "generate");
  log(first.event);
  if (!first.result) return { trace, packet: null, error: first.event.error, research: r.research, attempts: [] as string[][] };

  await opts.onStage?.("validate");
  let packet: CasePacket = first.result.output;
  const attempts = [validateCase(packet, urls)];
  log({ at: new Date().toISOString(), stage: "validate", ok: !attempts[0].length, output: { errors: attempts[0] } });

  // Repairs, each re-checked in code; still failing after that, the case is rejected rather than shown.
  const repair = async (rounds: number, extra: Record<string, unknown> = {}) => {
    for (let round = 1; round <= rounds && opts.repair !== false && attempts[attempts.length - 1].length; round++) {
      await opts.onStage?.("repair");
      const errors = attempts[attempts.length - 1];
      const fix = await write(
        SYSTEM,
        `${userPrompt}\n\nYour previous case:\n${JSON.stringify(packet)}\n\nIt failed these checks:\n${errors.map((e) => `- ${e}`).join("\n")}\n\n` +
          "Return the corrected case. Change only what's needed to fix the checks; keep everything else the same.",
        "repair",
      );
      log(fix.event);
      if (!fix.result) break;
      packet = fix.result.output;
      attempts.push(validateCase(packet, urls));
      log({ at: new Date().toISOString(), stage: "validate", ok: !attempts[attempts.length - 1].length, output: { errors: attempts[attempts.length - 1], afterRepair: round, ...extra } });
    }
  };
  await repair(MAX_REPAIRS);

  // Still failing: one fresh draft (a new case, not another patch), checked the same way. Repairs tend to fix one unit
  // slip and add another; a clean rewrite often doesn't make the slip at all.
  if (attempts[attempts.length - 1].length && opts.repair !== false) {
    await opts.onStage?.("generate");
    const fresh = await write(SYSTEM, userPrompt, "generate");
    log(fresh.event);
    if (fresh.result) {
      await opts.onStage?.("validate");
      packet = fresh.result.output;
      attempts.push(validateCase(packet, urls));
      log({ at: new Date().toISOString(), stage: "validate", ok: !attempts[attempts.length - 1].length, output: { errors: attempts[attempts.length - 1], freshDraft: true } });
      // The fresh draft gets one repair of its own (in Dec 9 demo checks a fresh draft with one slip got rejected).
      await repair(1, { freshDraft: true });
    }
  }

  const last = attempts[attempts.length - 1];
  return { trace, packet: last.length ? null : packet, draft: packet, error: last.length ? "The generated case didn't add up, even after repairs." : undefined, research: r.research, attempts };
}

/** Runs the pipeline for a session, saving each stage so the page can show progress and survive a reload. */
export async function generateForSession(id: string, industry: string) {
  const out = await buildCase(industry, { onStage: (stage) => updateSession(id, (s) => void (s.stage = stage)) });
  await updateSession(id, (s) => {
    s.trace.push(...out.trace);
    s.sources = out.research?.sources;
    if (out.packet) {
      s.packet = out.packet;
      s.stage = "ready";
      s.turns.push({ role: "interviewer", text: `${out.packet.situation} ${out.packet.question}`, at: new Date().toISOString() });
    } else {
      s.stage = "failed";
      s.error = out.error; // the rejected drafts stay in the trace
    }
  });
}
