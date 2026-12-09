import { NextResponse } from "next/server";
import { getSession, publicView, updateSession } from "@/lib/store";

/** The Hint button: reveals the next hint, if any are left. Hints the interviewer gave count too (same counter). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const s = await getSession(id);
  if (!s?.packet) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (s.ended) return NextResponse.json({ session: publicView(s) });
  const fresh = await updateSession(id, (x) => {
    if (x.hintsUsed >= (x.packet?.hints.length ?? 0)) return x;
    const h = x.packet!.hints[x.hintsUsed++];
    x.trace.push({ at: new Date().toISOString(), stage: "hint", ok: true, output: { id: h.id, text: h.text, from: "hint button" } });
    return x;
  });
  return NextResponse.json({ session: publicView(fresh) });
}
