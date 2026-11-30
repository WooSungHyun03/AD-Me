import { describe, expect, it } from "vitest";
import { formatKoreanDateTime } from "@/lib/date-format";

describe("formatKoreanDateTime", () => {
  it("formats midnight consistently in Seoul time", () => {
    expect(formatKoreanDateTime("2026-11-30T15:28:05.000Z")).toBe(
      "2026. 12. 1. 오전 12:28:05",
    );
  });

  it("formats afternoon consistently in Seoul time", () => {
    expect(formatKoreanDateTime("2026-12-01T08:09:07.000Z")).toBe(
      "2026. 12. 1. 오후 5:09:07",
    );
  });
});
