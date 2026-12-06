import "server-only";
import { google } from "@ai-sdk/google";
import { generateText, Output } from "ai";
import { caseSchema, type CasePacket } from "./case";
import { caseOptions, traced } from "./ai";
import { updateSession, type TraceEvent } from "./store";
import { validateCase } from "./validate";
import { getRecord, putRecord } from "./records";

/**
 * Builds a case in four stages, each its own model call or check:
 * research (web search, cached per industry) -> write the case -> validate in code -> one repair if it failed.
 * A case that still fails is rejected: nobody gets interviewed on numbers that don't add up.
 */

type Research = { text: string; sources: { title: string; url: string }[] };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);

/** Web search has no free allowance on some keys. After a quota error, skip it for an hour instead of paying the wait
 *  on every case; the case is then written without real-world sources. */
let searchBlockedUntil = 0;

async function research(industry: string): Promise<{ research: Research | null; event?: TraceEvent }> {
  const cached = await getRecord<Research>("research", slug(industry));
  if (cached) return { research: cached };
  if (Date.now() < searchBlockedUntil) {
    return { research: null, event: { at: new Date().toISOString(), stage: "research", ok: false, error: "Skipped: web search hit its quota within the last hour." } };
  }

  const prompt =
    `Search the web for how a typical ${industry} business makes money: what it charges, its main cost lines, and a recent trend ` +
    `that has squeezed or helped profits. Answer in 4-6 short factual bullets, each naming its source.`;
  const { result, event } = await traced(
    "case", "research",
    { prompt },
    (model, opts) => generateText({ model, tools: { google_search: google.tools.googleSearch({}) }, prompt, ...caseOptions, ...opts, maxRetries: 0 }),
    (r) => ({ output: { text: r.text, sources: r.sources }, usage: r.usage }),
    { fallback: false }, // the search tool is Google's own
  );
  if (!result) {
    if (/limit|quota/i.test(event.error ?? "")) searchBlockedUntil = Date.now() + 60 * 60_000;
    return { research: null, event };
  }
  const sources = result.sources.flatMap((s) => (s.sourceType === "url" ? [{ title: s.title ?? new URL(s.url).hostname, url: s.url }] : []));
  const r: Research = { text: result.text, sources: [...new Map(sources.map((s) => [s.url, s])).values()].slice(0, 8) };
  if (r.sources.length) await putRecord("research", slug(industry), r);
  return { research: r, event };
}

const SYSTEM = `You write beginner consulting case interviews: profitability cases for undergraduates.

The case is fictional. Its company and every number in its exhibits are invented, realistic for the industry, and easy to do by hand (round numbers, no more than one decimal).
Shape: the client's profit fell (or is falling); the candidate must find out why by splitting profit into revenue (price x volume) and costs (fixed and variable), find the driver, and recommend what to do.

Rules:
- Exhibits hold every number the solution needs. Two or three exhibits, one unit each, at most 6 rows and 4 columns.
- Each solution step is a formula over variable names (exhibit cells you list in "variables") and earlier step names. "value" must equal the formula's result exactly.
- Keep units consistent: if one exhibit is in $ millions and another in $ per unit and thousand units, convert inside the formula.
- The situation and question must not reveal the driver or any computed result.
- Hints go from a gentle nudge to a strong pointer, never the answer.
- realWorld: only facts from the research below, each with one of the listed source URLs copied exactly. Never invent a link.`;

function prompt(industry: string, r: Research | null) {
  const res = r
    ? `Research (real world, for flavour and realism only):\n${r.text}\n\nSource URLs you may cite:\n${r.sources.map((s) => `- ${s.url} (${s.title})`).join("\n")}`
    : "No research is available: leave realWorld empty.";
  return `Industry: ${industry}\n\n${res}\n\nWrite the case.`;
}

async function write(system: string, userPrompt: string, stage: "generate" | "repair") {
  return traced("case", stage,
    { system, prompt: userPrompt },
    (model, opts) => generateText({ model, output: Output.object({ schema: caseSchema }), system, prompt: userPrompt, ...caseOptions, ...opts }),
    (r) => ({ output: r.output, usage: r.usage }),
  );
}

/** Builds and checks a case. Exported for the evaluation scripts, which call it without a session. */
export async function buildCase(industry: string, opts: { repair?: boolean; onStage?: (s: "generate" | "validate" | "repair") => Promise<void> } = {}) {
  const trace: TraceEvent[] = [];
  const log = (e?: TraceEvent) => e && trace.push(e);

  const r = await research(industry);
  log(r.event);
  const urls = r.research ? r.research.sources.map((s) => s.url) : null;

  await opts.onStage?.("generate");
  const userPrompt = prompt(industry, r.research);
  const first = await write(SYSTEM, userPrompt, "generate");
  log(first.event);
  if (!first.result) return { trace, packet: null, error: first.event.error, research: r.research, attempts: [] as string[][] };

  await opts.onStage?.("validate");
  let packet: CasePacket = first.result.output;
  const attempts = [validateCase(packet, urls)];
  log({ at: new Date().toISOString(), stage: "validate", ok: !attempts[0].length, output: { errors: attempts[0] } });

  if (attempts[0].length && opts.repair !== false) {
    await opts.onStage?.("repair");
    const fix = await write(
      SYSTEM,
      `${userPrompt}\n\nYour previous case:\n${JSON.stringify(packet)}\n\nIt failed these checks:\n${attempts[0].map((e) => `- ${e}`).join("\n")}\n\n` +
        "Return the corrected case. Change only what's needed to fix the checks; keep everything else the same.",
      "repair",
    );
    log(fix.event);
    if (fix.result) {
      packet = fix.result.output;
      attempts.push(validateCase(packet, urls));
      log({ at: new Date().toISOString(), stage: "validate", ok: !attempts[1].length, output: { errors: attempts[1], afterRepair: true } });
    }
  }

  const last = attempts[attempts.length - 1];
  return { trace, packet: last.length ? null : packet, draft: packet, error: last.length ? "The generated case didn't add up, even after a repair." : undefined, research: r.research, attempts };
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
