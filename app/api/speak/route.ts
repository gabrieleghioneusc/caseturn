/**
 * The interviewer's voice. With an ElevenLabs key this returns MP3; without one it answers 204 and the browser
 * speaks with its own voice instead.
 */
export async function POST(req: Request) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return new Response(null, { status: 204 });
  const { text } = await req.json().catch(() => ({ text: "" }));
  if (typeof text !== "string" || !text.trim()) return new Response(null, { status: 400 });
  const voice = process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb";
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text: text.slice(0, 1200), model_id: "eleven_flash_v2_5" }),
  });
  // Out of free credits or any other failure: fall back to the browser voice.
  if (!r.ok || !r.body) return new Response(null, { status: 204 });
  return new Response(r.body, { headers: { "content-type": "audio/mpeg" } });
}
