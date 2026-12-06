import { NextResponse } from "next/server";
import { getSession, publicView } from "@/lib/store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession((await params).id);
  return s ? NextResponse.json(publicView(s)) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
