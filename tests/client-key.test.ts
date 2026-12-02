import { expect, it } from "vitest";
import { clientKey } from "@/lib/client-key";

const headers = (values: Record<string, string>) => new Headers(values);

it("ignores client-writable forwarding headers so a caller cannot mint throttle buckets", () => {
  const spoof = headers({ "x-forwarded-for": "203.0.113.9", "x-real-ip": "203.0.113.10" });
  expect(clientKey(spoof, false)).toBe("shared");
  expect(clientKey(spoof, true)).toBe("shared");
});

it("uses the platform-overwritten address on Vercel and rejects non-IP values", () => {
  expect(clientKey(headers({ "x-vercel-forwarded-for": "203.0.113.9" }), true)).toBe("203.0.113.9");
  expect(clientKey(headers({ "x-vercel-forwarded-for": "not-an-ip" }), true)).toBe("shared");
  expect(clientKey(headers({ "x-vercel-forwarded-for": "203.0.113.9" }), false)).toBe("shared");
});
