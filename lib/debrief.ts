import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { caseOptions, traced } from "./ai";
import { close } from "./expr";
import { updateSession, type Session } from "./store";
import { computeSteps } from "./validate";

/** "80" said about $80 million is right when the solution works in dollars (80,000,000): seen Dec 8, where a correct
 *  candidate was marked wrong on every step. Sign is ignored ("fell 6" vs -6). */
const sameUpToScale = (a: number, b: number) => [1, 1e3, 1e6, 1e9, 1e-3, 1e-6, 1e-9].some((k) => close(Math.abs(a), Math.abs(b) * k));

/**
 * The debrief is the only stage that sees the hidden solution, and only after the interview has ended.
 * The model reads the transcript and pulls out what the candidate said for each solution step; code then decides
 * whether each number was right, against values recomputed from the exhibits. Feedback must quote the candidate.
 */

const feedbackSchema = z.object({
  summary: z.string().describe("Two sentences on how the candidate did overall"),
  scores: z.object({
    structure: z.number().describe("1-5: did they break profit into revenue and costs and work through it in order"),
    math: z.number().describe("1-5: were their calculations right and clearly stated"),
    insight: z.number().describe("1-5: did they find the real driver and recommend something sensible"),
  }),
  steps: z
    .array(
      z.object({
        step: z.string().describe("The solution step's name, exactly as given"),
        quote: z.string().describe("The candidate's words where they gave that final number, copied exactly; empty if they never did"),
        value: z.number().nullable().describe("The final number they gave for this step, in the step's unit (if they corrected themselves, the corrected one); null if none"),
      }),
    )
    .describe("One entry per solution step"),
  strengths: z.array(z.object({ point: z.string(), quote: z.string().describe("Their words, copied exactly") })).describe("One to three"),
  improvements: z.array(z.object({ point: z.string(), quote: z.string().describe("Their words, copied exactly, or empty"), better: z.string().describe("What a stronger answer would say") })).describe("One to three"),
});

type Feedback = z.infer<typeof feedbackSchema>;
export type Debrief = Omit<Feedback, "steps"> & {
  steps: (Feedback["steps"][number] & { label: string; formula: string; expected: number | null; unit: string; correct: boolean | null })[];
  /** Quotes the model attributed to the candidate that aren't in the transcript. */
  unverifiedQuotes: string[];
};

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9.$% ]/g, " ").replace(/\s+/g, " ").trim();

export async function runDebrief(s: Session): Promise<{ ok: true; debrief: Debrief } | { ok: false; error: string }> {
  const p = s.packet!;
  const steps = computeSteps(p);
  const transcript = s.turns.map((t) => `${t.role === "interviewer" ? "Interviewer" : "Candidate"}: ${t.text}`).join("\n");
  const system = `You debrief a candidate after a beginner profitability case interview. Be specific, fair and brief. Judge only what's in the transcript: the content and structure of their answers, not delivery or tone. Quote the candidate exactly.`;
  const prompt = `Case: ${p.title} (${p.company})
Question: ${p.question}

Solution steps (name: label = formula = value unit):
${steps.map((st) => `${st.name}: ${st.label} = ${st.formula} = ${st.value} ${st.unit}`).join("\n")}
Key finding: ${p.solution.finding}
Strong recommendation: ${p.solution.recommendation}

Transcript:
${transcript}`;

  const { result, event } = await traced(
    "case", "debrief",
    { system, prompt },
    (model, opts) => generateText({ model, output: Output.object({ schema: feedbackSchema }), system, prompt, ...caseOptions, ...opts }),
    (r) => ({ output: r.output, usage: r.usage }),
  );
  if (!result) {
    await updateSession(s.id, (x) => void x.trace.push(event));
    return { ok: false, error: event.error ?? "The debrief failed." };
  }

  const f = result.output;
  const said = norm(s.turns.filter((t) => t.role === "candidate").map((t) => t.text).join(" "));
  const quotes = [...f.steps.map((x) => x.quote), ...f.strengths.map((x) => x.quote), ...f.improvements.map((x) => x.quote)].filter(Boolean);
  const debrief: Debrief = {
    ...f,
    steps: steps.map((st) => {
      const c = f.steps.find((x) => x.step === st.name);
      const value = c?.value ?? null;
      return {
        step: st.name,
        label: st.label,
        formula: st.formula,
        expected: st.value,
        unit: st.unit,
        quote: c?.quote ?? "",
        value,
        correct: value === null || st.value === null ? null : sameUpToScale(value, st.value),
      };
    }),
    unverifiedQuotes: quotes.filter((q) => !said.includes(norm(q))),
  };
  // The math score has to agree with the code's step check (seen Dec 9: every step right, math scored 2/5, because the
  // interviewer had wrongly doubted a number). All steps right: at least 4. Most given steps wrong: at most 2.
  const judged = debrief.steps.filter((x) => x.correct !== null);
  const right = judged.filter((x) => x.correct).length;
  const modelMath = debrief.scores.math;
  if (judged.length && right === debrief.steps.length) debrief.scores = { ...debrief.scores, math: Math.max(modelMath, 4) };
  else if (judged.length && right < judged.length / 2) debrief.scores = { ...debrief.scores, math: Math.min(modelMath, 2) };

  await updateSession(s.id, (x) => {
    x.trace.push(event, { at: new Date().toISOString(), stage: "debrief-check", ok: !debrief.unverifiedQuotes.length, output: { steps: debrief.steps.map(({ step, value, expected, correct }) => ({ step, value, expected, correct })), unverifiedQuotes: debrief.unverifiedQuotes, mathScore: { model: modelMath, final: debrief.scores.math } } });
    x.debrief = debrief;
  });
  return { ok: true, debrief };
}
