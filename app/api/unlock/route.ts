import { NextResponse } from "next/server";
import { COOKIE, passHash } from "@/lib/passcode";

export async function POST(req: Request) {
  const code = process.env.CASETURN_PASSCODE;
  const { passcode } = await req.json().catch(() => ({ passcode: "" }));
  if (!code || passcode !== code) return NextResponse.json({ error: "Wrong passcode." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await passHash(code), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 60 });
  return res;
}
