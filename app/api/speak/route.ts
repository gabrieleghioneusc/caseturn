/**
 * The interviewer's voice, as MP3: ElevenLabs if ELEVENLABS_API_KEY is set, otherwise OpenAI's speech model. If neither
 * works it answers 204 and the browser speaks with its own (robotic) voice instead.
 */
export async function POST(req: Request) {
  const { text } = await req.json().catch(() => ({ text: "" }));
  if (typeof text !== "string" || !text.trim()) return new Response(null, { status: 400 });
  const r = (await elevenlabs(text.slice(0, 1200))) ?? (await openai(text.slice(0, 1200)));
  if (!r?.ok || !r.body) return new Response(null, { status: 204 });
  return new Response(r.body, { headers: { "content-type": "audio/mpeg" } });
}

async function elevenlabs(text: string) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return null;
  const voice = process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb";
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_flash_v2_5" }),
  }).catch(() => null);
  return r?.ok ? r : null; // out of free credits: try OpenAI
}

async function openai(text: string) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  return fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice: process.env.CASETURN_VOICE || "coral",
      input: text,
      instructions: "You are a warm, composed consulting interviewer talking with a candidate. Natural conversational pace, clear and friendly, not salesy.",
      response_format: "mp3",
    }),
  }).catch(() => null);
}
