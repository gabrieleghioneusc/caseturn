import { NextResponse } from "next/server";
import { runTurn } from "@/lib/interview";
import { getSession, publicView } from "@/lib/store";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession((await params).id);
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (s.stage !== "ready" || !s.packet) return NextResponse.json({ error: "The case isn't ready." }, { status: 409 });
  if (s.ended) return NextResponse.json({ error: "This interview has ended." }, { status: 409 });
  const { text } = await req.json().catch(() => ({ text: "" }));
  const answer = typeof text === "string" ? text.trim().slice(0, 4000) : "";
  if (!answer) return NextResponse.json({ error: "Say or type an answer first." }, { status: 400 });

  const r = await runTurn(s, answer);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 502 });
  const fresh = (await getSession(s.id))!;
  return NextResponse.json({ session: publicView(fresh), ended: r.ended });
}
