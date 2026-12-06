import { NextResponse } from "next/server";
import { transcribe } from "@/lib/transcribe";
import { getSession } from "@/lib/store";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession((await params).id);
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const audio = new Uint8Array(await req.arrayBuffer());
  if (audio.byteLength < 1000) return NextResponse.json({ error: "Didn't catch any audio." }, { status: 400 });
  if (audio.byteLength > 15_000_000) return NextResponse.json({ error: "That recording is too long." }, { status: 413 });
  const r = await transcribe(s, audio, req.headers.get("content-type") || "audio/wav");
  return r.ok ? NextResponse.json({ text: r.text }) : NextResponse.json({ error: r.error }, { status: 502 });
}
