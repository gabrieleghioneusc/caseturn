/** The deployed app sits behind one shared passcode (CASETURN_PASSCODE). The cookie holds its hash, never the passcode. */
export const COOKIE = "caseturn_pass";

export async function passHash(passcode: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`caseturn:${passcode}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
