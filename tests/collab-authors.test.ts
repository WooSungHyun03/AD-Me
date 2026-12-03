import { describe, expect, it } from "vitest";
import { pickCollabAuthor } from "@/lib/collab-authors";
import { VERIFIED_CHANNEL_IDS } from "@/lib/verified-channels";

const authors = [...VERIFIED_CHANNEL_IDS].map((channel_id) => ({ channel_id }));
describe("collab authors", () => {
  it("is deterministic and picks only verified channels", () => {
    const post = { id: "a1", categories: ["뷰티"] };
    const a = pickCollabAuthor(post, authors);
    expect(a).toEqual(pickCollabAuthor(post, [...authors].reverse()));
    expect(VERIFIED_CHANNEL_IDS.has(a!.channel_id)).toBe(true);
  });
  it("prefers channels whose topics fit", () => {
    expect(pickCollabAuthor({ id: "x", categories: ["게임"] }, authors)?.channel_id).toBe("UCD8r5Jgns2V64-NcUmXclpg");
  });
  it("returns nothing without authors", () => {
    expect(pickCollabAuthor({ id: "x", categories: [] }, [])).toBeUndefined();
  });
});
