import "server-only";
import { openai } from "@ai-sdk/openai";
import { generateText, transcribe as speechToText } from "ai";
import { FALLBACK, traced } from "./ai";
import { updateSession, type Session } from "./store";

/**
 * Speech to text (OpenAI, Gemini as backup). The prompt carries the case's own vocabulary (company, exhibit and row names), so
 * "COGS" or the client's name come out right, and asks for numbers as digits so the grounding check can read them.
 */
export async function transcribe(s: Session, audio: Uint8Array, mediaType: string) {
  const p = s.packet;
  const vocab = p ? [p.company, ...p.exhibits.flatMap((e) => [e.title, ...e.rows.map((r) => r.label)])].join(", ") : "";
  const terms = `${vocab}, revenue, profit, margin, fixed costs, variable costs, COGS, breakeven`;
  // No example numbers here: given a silent clip, a model can read examples back as if the candidate said them
  // (it once "heard" the exact figures from this prompt). The browser also refuses to send silent clips.
  const prompt =
    "Transcribe this answer from a candidate in a business case interview, word for word. " +
    "Write numbers as digits, with currency symbols, percent signs and units where spoken. " +
    `Terms that may come up: ${terms}. ` +
    "Output only the words actually spoken. If there is no clear speech, output nothing.";

  const { result, event } = await traced(
    "live", "transcribe",
    { prompt, audioBytes: audio.byteLength, mediaType },
    async (model, opts, provider) => {
      if (provider === "google") {
        const r = await generateText({ model, messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "file", data: audio, mediaType }] }], ...opts });
        return { text: r.text, usage: r.usage as unknown };
      }
      // OpenAI's speech-to-text model takes a prompt as context to match, not instructions, so it gets the terms only.
      const r = await speechToText({ model: openai.transcription(FALLBACK.transcribe), audio, providerOptions: { openai: { prompt: `Business case interview. Terms: ${terms}.` } }, ...opts });
      return { text: r.text, usage: { model: FALLBACK.transcribe, seconds: r.durationInSeconds } as unknown };
    },
    (r) => ({ output: r.text, usage: r.usage }),
  );
  await updateSession(s.id, (x) => void x.trace.push(event));
  if (!result) return { ok: false as const, error: event.error ?? "Transcription failed." };
  // On silence a speech model may read its own prompt back ("Business case interview. Terms: ..."). Drop that.
  const text = result.text.trim();
  const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const echo = !!flat(text) && (flat(prompt).includes(flat(text)) || flat(`Business case interview. Terms: ${terms}.`).includes(flat(text)));
  return { ok: true as const, text: echo ? "" : text };
}
