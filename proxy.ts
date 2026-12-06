import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, passHash } from "./lib/passcode";

// Without CASETURN_PASSCODE (local dev) everything is open. With it, every page and API needs the passcode cookie.
export async function proxy(req: NextRequest) {
  const code = process.env.CASETURN_PASSCODE;
  if (!code || req.cookies.get(COOKIE)?.value === (await passHash(code))) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Locked" }, { status: 401 });
  const url = new URL("/unlock", req.url);
  url.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!unlock|api/unlock|_next|icon.svg|favicon.ico).*)"],
};
