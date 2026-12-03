import { describe, expect, it } from "vitest";
import { channelTopics, lookupChannel, parseChannelRef } from "@/lib/youtube-channel-lookup";

const id = "UC" + "a".repeat(22);
describe("parseChannelRef", () => {
  it("accepts channel ids, handles and youtube urls", () => {
    expect(parseChannelRef(id)).toEqual({ kind: "id", value: id });
    expect(parseChannelRef("@tzuyang")).toEqual({ kind: "handle", value: "@tzuyang" });
    expect(parseChannelRef("https://www.youtube.com/@%EA%B6%A4%EB%B3%80%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%BB%A4")).toEqual({ kind: "handle", value: "@궤변브레이커" });
    expect(parseChannelRef("@한글채널")).toEqual({ kind: "handle", value: "@한글채널" });
    expect(parseChannelRef("https://www.youtube.com/@tzuyang/videos")).toEqual({ kind: "handle", value: "@tzuyang" });
    expect(parseChannelRef(`youtube.com/channel/${id}/`)).toEqual({ kind: "id", value: id });
  });
  it("rejects other hosts, credentials, ports and unknown paths", () => {
    for (const bad of ["https://evil.com/@x1234", "https://user:pw@www.youtube.com/@abcd", "https://www.youtube.com:444/@abcd", "https://www.youtube.com/watch?v=abc", "http://127.0.0.1/@abcd", ""])
      expect(parseChannelRef(bad)).toBeNull();
  });
});
describe("channelTopics", () => {
  it("maps topic categories and keywords to public topics", () => {
    expect(channelTopics(["https://en.wikipedia.org/wiki/Food"], "")).toEqual(["음식"]);
    expect(channelTopics([], "집에서 하는 홈트 운동 브이로그")).toEqual(expect.arrayContaining(["건강·운동", "라이프스타일"]));
  });
});
describe("lookupChannel", () => {
  const ok = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  it("normalises a channel and hides unavailable counts", async () => {
    const profile = await lookupChannel({ kind: "id", value: id }, "k", ok({ items: [{ id, snippet: { title: "요리 채널", description: "레시피" }, statistics: { hiddenSubscriberCount: true } }] }));
    expect(profile).toMatchObject({ channelId: id, title: "요리 채널", subscribers: null, topics: ["음식"] });
  });
  it("reports not found, quota and missing key", async () => {
    await expect(lookupChannel({ kind: "id", value: id }, "k", ok({ items: [] }))).rejects.toMatchObject({ kind: "not_found" });
    await expect(lookupChannel({ kind: "id", value: id }, "k", ok({}, 403))).rejects.toMatchObject({ kind: "quota" });
    await expect(lookupChannel({ kind: "id", value: id }, "")).rejects.toMatchObject({ kind: "unavailable" });
  });
});
