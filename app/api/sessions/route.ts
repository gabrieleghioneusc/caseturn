import { after, NextResponse } from "next/server";
import { INDUSTRIES } from "@/lib/case";
import { hasKey } from "@/lib/ai";
import { generateForSession } from "@/lib/generate";
import { createSession } from "@/lib/store";

export async function POST(req: Request) {
  if (!hasKey()) return NextResponse.json({ error: "Add GOOGLE_GENERATIVE_AI_API_KEY to .env.local." }, { status: 500 });
  const body = await req.json().catch(() => ({}));
  const raw = typeof body.industry === "string" ? body.industry.trim().slice(0, 60) : "";
  const industry = raw || INDUSTRIES[Math.floor(Math.random() * INDUSTRIES.length)];
  // Experiment 1 switch: "full" puts every exhibit in the interviewer's context instead of retrieval.
  const mode = body.mode === "full" ? "full" : "retrieval";
  const s = await createSession(industry, mode);
  after(() => generateForSession(s.id, industry));
  return NextResponse.json({ id: s.id });
}
