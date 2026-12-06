import { NextResponse } from "next/server";
import { runDebrief } from "@/lib/debrief";
import { getSession, publicView, updateSession } from "@/lib/store";

/** Ends the interview (once) and builds the debrief. Safe to call again if the debrief failed. */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const s = await getSession(id);
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (s.stage !== "ready" || !s.packet) return NextResponse.json({ error: "The case isn't ready." }, { status: 409 });
  if (!s.ended) await updateSession(id, (x) => void (x.ended ??= new Date().toISOString()));
  if (!s.debrief) {
    const r = await runDebrief((await getSession(id))!);
    if (!r.ok) return NextResponse.json({ error: r.error, session: publicView((await getSession(id))!) }, { status: 502 });
  }
  return NextResponse.json({ session: publicView((await getSession(id))!) });
}
