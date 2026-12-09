import { after, NextResponse } from "next/server";
import { INDUSTRIES } from "@/lib/case";
import { hasKey } from "@/lib/ai";
import { generateForSession } from "@/lib/generate";
import { createSession, getSession } from "@/lib/store";

export async function POST(req: Request) {
  if (!hasKey()) return NextResponse.json({ error: "The model API key is missing." }, { status: 500 });
  const body = await req.json().catch(() => ({}));
  const raw = typeof body.industry === "string" ? body.industry.trim().replace(/\s+/g, " ").slice(0, 300) : "";
  const industry = raw || INDUSTRIES[Math.floor(Math.random() * INDUSTRIES.length)];
  // Experiment 1 switch: "full" puts every exhibit in the interviewer's context instead of retrieval.
  const mode = body.mode === "full" ? "full" : "retrieval";
  const s = await createSession(industry, mode);
  after(() => generateForSession(s.id, industry));
  return NextResponse.json({ id: s.id });
}

/** Past cases for this browser: it keeps the ids of its own cases and asks for just those. */
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter((x) => /^[a-z0-9-]{4,40}$/i.test(x)).slice(0, 30);
  const all = await Promise.all(ids.map((id) => getSession(id).catch(() => null)));
  const cases = all
    .filter((s) => s && s.stage !== "failed" && s.packet)
    .map((s) => ({
      id: s!.id,
      title: s!.packet!.title,
      createdAt: s!.createdAt,
      ended: !!s!.ended,
      score: s!.debrief ? Math.round(((s!.debrief.scores.structure + s!.debrief.scores.math + s!.debrief.scores.insight) / 3) * 10) / 10 : null,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ cases });
}
