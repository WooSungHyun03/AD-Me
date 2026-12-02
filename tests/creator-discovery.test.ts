import { describe, expect, it, vi } from "vitest";
import {
  activeFilterChips,
  directoryHref,
  filterChannels,
  pageWindow,
  paginate,
  parseDirectoryFilters,
  queryDirectory,
  reachRatio,
  sortChannels,
} from "@/lib/creator-discovery";
import { readAllYoutubeDirectory } from "@/lib/youtube-directory";
import type { FeaturedChannel } from "@/lib/featured-youtube";

const NOW = Date.parse("2026-12-02T00:00:00Z");
const day = 86_400_000;
let seq = 0;
function channel(
  over: Partial<FeaturedChannel> & { topics?: string[]; uploadedDaysAgo?: number } = {},
): FeaturedChannel {
  const { topics, uploadedDaysAgo, ...rest } = over;
  seq += 1;
  return {
    channel_id: "UC" + String(seq).padStart(22, "a"),
    title: "채널" + seq,
    subscriber_count: 1000,
    fetched_at: "2026-12-01T00:00:00Z",
    average_views: 500,
    view_sample_size: 10,
    metadata: { topics: topics ?? [], videoCount: 10 },
    videos:
      uploadedDaysAgo == null
        ? []
        : [
            {
              id: "abcdefghijk",
              title: "v",
              publishedAt: new Date(NOW - uploadedDaysAgo * day).toISOString(),
            },
          ],
    ...rest,
  } as FeaturedChannel;
}
const parse = (q: string) => parseDirectoryFilters(new URLSearchParams(q));

describe("parseDirectoryFilters", () => {
  it("defaults and ignores unknown or invalid values", () => {
    expect(parse("")).toMatchObject({
      q: "",
      topics: [],
      subsMin: null,
      subsMax: null,
      sort: "subscribers",
      page: 1,
      verified: false,
    });
    const f = parse(
      "sort=evil&subs-min=-5&views-min=abc&active=99&page=zero&topic=없는주제&x=1&verified=yes",
    );
    expect(f).toMatchObject({
      sort: "subscribers",
      subsMin: null,
      viewsMin: null,
      active: null,
      page: 1,
      topics: [],
      verified: false,
    });
  });
  it("reads valid values, legacy aliases and swaps inverted ranges", () => {
    const f = parse(
      "q=%20맛집%20&topic=음식&topic=음식&topic=테크·게임&subs-min=5000&subs-max=100&views-min=1000&active=7&verified=1&sort=views&page=3",
    );
    expect(f).toEqual({
      q: "맛집",
      topics: ["음식", "테크·게임"],
      subsMin: 100,
      subsMax: 5000,
      viewsMin: 1000,
      active: 7,
      verified: true,
      sort: "views",
      page: 3,
    });
    expect(parse("subscribers=100k-1m&yt-sort=name&yt-topic=음식")).toMatchObject({
      subsMin: 100_000,
      subsMax: 999_999,
      sort: "name",
      topics: ["음식"],
    });
    expect(parse("q=" + "a".repeat(81)).q).toBe("");
  });
  it("round-trips through directoryHref and omits defaults", () => {
    expect(directoryHref(parse(""))).toBe("/creators");
    const f = parse("q=a&topic=음식&subs-min=1&sort=name&page=2");
    expect(parse(directoryHref(f, { page: 2 }).split("?")[1])).toEqual(f);
    expect(directoryHref(f)).not.toContain("page=");
  });
});

describe("filterChannels", () => {
  const a = channel({ title: "먹방왕", subscriber_count: 5_000, average_views: 800, topics: ["Food"], uploadedDaysAgo: 3 });
  const b = channel({ title: "게임", subscriber_count: 500_000, average_views: 90_000, topics: ["Video_game"], uploadedDaysAgo: 20 });
  const c = channel({ title: "비공개", subscriber_count: null, average_views: null });
  const all = [a, b, c];
  it("applies each filter", () => {
    expect(filterChannels(all, parse("q=먹방"), NOW)).toEqual([a]);
    expect(filterChannels(all, parse("topic=테크·게임&topic=음식"), NOW)).toEqual([a, b]);
    expect(filterChannels(all, parse("subs-min=10000"), NOW)).toEqual([b]);
    expect(filterChannels(all, parse("subs-max=10000"), NOW)).toEqual([a]);
    expect(filterChannels(all, parse("views-min=1000"), NOW)).toEqual([b]);
    expect(filterChannels(all, parse("active=7"), NOW)).toEqual([a]);
    expect(filterChannels(all, parse("active=30"), NOW)).toEqual([a, b]);
  });
  it("verified-only keeps channels with a registered owner", () => {
    const v = channel({ creator_id: "x" });
    expect(filterChannels([a, v], parse("verified=1"), NOW)).toEqual([v]);
  });
});

describe("sortChannels", () => {
  const low = channel({ title: "나", subscriber_count: 10, average_views: 5 });
  const high = channel({ title: "가", subscriber_count: 1000, average_views: 100 });
  const none = channel({ title: "다", subscriber_count: null, average_views: null });
  it("sorts both directions with missing values last", () => {
    expect(sortChannels([low, none, high], "subscribers")).toEqual([high, low, none]);
    expect(sortChannels([high, none, low], "subscribers-asc")).toEqual([low, high, none]);
    expect(sortChannels([low, none, high], "views")).toEqual([high, low, none]);
    expect(sortChannels([low, none, high], "name").map((x) => x.title)).toEqual(["가", "나", "다"]);
  });
  it("derives reach only from real values", () => {
    expect(reachRatio(high)).toBeCloseTo(0.1);
    expect(reachRatio(none)).toBeNull();
    expect(sortChannels([high, low, none], "reach")[0]).toBe(low);
  });
  it("puts verified first only for the default sort", () => {
    const verified = channel({ title: "인증", subscriber_count: 1, average_views: 1, creator_id: "owner" });
    expect(sortChannels([high, verified], "subscribers")[0]).toBe(verified);
    expect(sortChannels([high, verified], "views")[0]).toBe(high);
  });
});

describe("pagination and chips", () => {
  it("clamps pages and slices", () => {
    const items = Array.from({ length: 45 }, (_, i) => i);
    expect(paginate(items, 1)).toMatchObject({ page: 1, pages: 3, total: 45 });
    expect(paginate(items, 3).items).toHaveLength(5);
    expect(paginate(items, 99).page).toBe(3);
    expect(paginate([], 1)).toMatchObject({ pages: 1, items: [] });
  });
  it("queryDirectory filters, sorts and pages together", () => {
    const list = Array.from({ length: 30 }, (_, i) => channel({ subscriber_count: i * 100 }));
    const r = queryDirectory(list, parse("subs-min=500&page=2"), NOW);
    expect(r.total).toBe(25);
    expect(r.items).toHaveLength(5);
  });
  it("page window keeps ends and neighbours", () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
  });
  it("active chips each remove only their filter", () => {
    const f = parse("q=a&topic=음식&subs-min=1&views-min=10&active=7&verified=1");
    const chips = activeFilterChips(f);
    expect(chips.map((c) => c.key)).toEqual(["q", "topic-음식", "subs", "views", "active", "verified"]);
    expect(directoryHref(f, chips[2].patch)).not.toContain("subs-");
    expect(directoryHref(f, chips[2].patch)).toContain("q=a");
  });
});

describe("readAllYoutubeDirectory", () => {
  const item = (n: number) => ({
    channel_id: "UC" + String(n).padStart(22, "x"),
    title: "t",
    subscriber_count: 1,
    fetched_at: "2026-12-01T00:00:00Z",
    videos: [],
  });
  it("follows cursors, de-duplicates and stops at the bound", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ error: null, data: { version: 1, total: 3, nextCursor: "c1", items: [item(1), item(2)] } })
      .mockResolvedValueOnce({ error: null, data: { version: 1, total: 3, nextCursor: null, items: [item(2), item(3)] } });
    const all = await readAllYoutubeDirectory({ rpc });
    expect(all).toHaveLength(3);
    expect(rpc.mock.calls[1][1].p_cursor).toBe("c1");
    const loop = vi
      .fn()
      .mockResolvedValue({ error: null, data: { version: 1, total: 1, nextCursor: "again", items: [item(9)] } });
    await readAllYoutubeDirectory({ rpc: loop }, 4);
    expect(loop).toHaveBeenCalledTimes(4);
  });
});
