import "server-only";
import { openai } from "@ai-sdk/openai";
import { generateText, transcribe as speechToText } from "ai";
import { FALLBACK, traced } from "./ai";
import { updateSession, type Session } from "./store";

/**
 * Speech to text with Gemini. The prompt carries the case's own vocabulary (company, exhibit and row names), so
 * "COGS" or the client's name come out right, and asks for numbers as digits so the grounding check can read them.
 */
export async function transcribe(s: Session, audio: Uint8Array, mediaType: string) {
  const p = s.packet;
  const vocab = p ? [p.company, ...p.exhibits.flatMap((e) => [e.title, ...e.rows.map((r) => r.label)])].join(", ") : "";
  const prompt =
    "Transcribe this answer from a candidate in a business case interview, word for word. " +
    "Write numbers as digits with their units ($4.50, 120,000 cups, 15%, $2 million). " +
    `Terms that may come up: ${vocab}, revenue, profit, margin, fixed costs, variable costs, COGS, breakeven. ` +
    "Output only the transcript. If there's no speech, output nothing.";

  const { result, event } = await traced(
    "live", "transcribe",
    { prompt, audioBytes: audio.byteLength, mediaType },
    async (model, opts, provider) => {
      if (provider === "google") {
        const r = await generateText({ model, messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "file", data: audio, mediaType }] }], ...opts });
        return { text: r.text, usage: r.usage as unknown };
      }
      // Backup: OpenAI's speech-to-text model, given the same vocabulary as a prompt.
      const r = await speechToText({ model: openai.transcription(FALLBACK.transcribe), audio, providerOptions: { openai: { prompt } }, ...opts });
      return { text: r.text, usage: { seconds: r.durationInSeconds } as unknown };
    },
    (r) => ({ output: r.text, usage: r.usage }),
  );
  await updateSession(s.id, (x) => void x.trace.push(event));
  return result ? { ok: true as const, text: result.text.trim() } : { ok: false as const, error: event.error ?? "Transcription failed." };
}
