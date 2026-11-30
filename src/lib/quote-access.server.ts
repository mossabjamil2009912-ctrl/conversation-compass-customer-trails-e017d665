import { createHash, timingSafeEqual } from "node:crypto";
import { useSession } from "@tanstack/react-start/server";

export type AccessMode = "user" | "admin";
type QuoteSession = { mode?: AccessMode; quoteIds?: string[] };

export function passwordMatches(input: string, expected: string | undefined): boolean {
  if (!expected) return false;
  return timingSafeEqual(createHash("sha256").update(input).digest(), createHash("sha256").update(expected).digest());
}

export function quoteSession(secret: string | undefined) {
  if (!secret || secret.length < 32) throw new Error("تعذر الدخول الآن");
  return useSession<QuoteSession>({
    name: "actes-quote-access", password: secret, maxAge: 60 * 60 * 24 * 7,
    cookie: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
  });
}

export async function requireQuoteAccess(pw: string, adminPassword: string | undefined, secret: string | undefined) {
  if (passwordMatches(pw, adminPassword)) return { mode: "admin" as const, session: null };
  const session = await quoteSession(secret);
  if (session.data.mode !== "user") throw new Error("غير مصرح بالدخول");
  return { mode: "user" as const, session };
}