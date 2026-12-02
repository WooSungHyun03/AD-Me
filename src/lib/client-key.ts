import { isIP } from "node:net";

// Throttle key for anonymous callers. Only the platform-overwritten header is trusted (same rule as
// request-budget-subjects.ts); x-real-ip / x-forwarded-for are client-writable off-platform, so honouring
// them would let one caller mint unlimited buckets. Anything else shares a single, stricter bucket.
export function clientKey(
  headers: Pick<Headers, "get">,
  vercel = process.env.VERCEL === "1",
) {
  const value = vercel ? headers.get("x-vercel-forwarded-for")?.trim() : undefined;
  return value && isIP(value) ? value : "shared";
}
