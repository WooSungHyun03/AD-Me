import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Production QA 2026-12-03: these pages showed the generic site title.
const pages = [
  "src/app/brand/products/page.tsx",
  "src/app/settings/team/page.tsx",
  "src/app/reports/page.tsx",
  "src/app/dashboard/(hub)/bulk-message/page.tsx",
  "src/app/chats/[id]/page.tsx",
];

describe("workspace page titles", () => {
  it.each(pages)("%s exports its own metadata title", (p) => {
    expect(readFileSync(p, "utf8")).toMatch(/export const metadata = \{ title: "[^"]+"/);
  });
});
