import { beforeEach, expect, it, vi } from "vitest";
import { recommendCreators } from "@/app/recommend-creators";
import { creators } from "@/lib/catalog";
const source = vi.hoisted(() => ({
  budget: vi.fn(),
  profiles: vi.fn(),
  directory: vi.fn(),
  configured: true,
  condition: vi.fn(),
  role: "brand",
  capabilities: vi.fn(),
  db: {} as Record<string, unknown>,
}));
vi.mock("@/lib/request-budget", () => ({
  reserveRequestBudget: source.budget,
}));
vi.mock("@/lib/product-condition-workflow", () => ({
  confirmedProductConditionContext: source.condition,
}));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  context: async () => ({ role: source.role, db: source.db }),
}));
vi.mock("@/lib/data", () => ({ publicCreators: source.profiles }));
vi.mock("@/lib/youtube-directory", () => ({
  readYoutubeDirectory: source.directory,
}));
vi.mock("@/lib/supabase", () => ({
  configured: () => source.configured,
  supabase: async () => ({rpc:source.capabilities}),
}));
const base = {
  ...creators[0],
  seed_id: "real-profile-fixture",
  name: "가상 계약 샘플",
  is_demo: false,
  published: true,
  is_available: true,
  platforms: ["youtube"],
  categories: ["음식"],
  price_min_krw: 10000,
  vibes: ["자연스러움"],
};
const form = (overrides: Record<string, string> = {}) => {
  const value = new FormData();
  for (const [key, item] of Object.entries({
    product: "가상 상품",
    audience: "성인 고객",
    category: "음식",
    preference: "자연스러움, 자연스러움",
    ...overrides,
  }))
    value.set(key, item);
  return value;
};
beforeEach(() => {
  vi.resetAllMocks();
  source.budget.mockResolvedValue(null);
  source.configured = true;
  source.role = "brand";
  source.capabilities.mockResolvedValue({data:[],error:null});
  source.profiles.mockResolvedValue([base]);
  source.directory.mockResolvedValue({
    items: [],
    total: 0,
    nextCursor: null,
    version: 1,
  });
});
it("consumes a confirmed format in scoring and rechecks a bound reference before catalogue reads", async () => {
  const reference = {
    id: "ad000000-0000-4000-8000-000000000001",
    sourceVersion: "a".repeat(64),
    promptVersion: "product-conditions-v2",
  };
  source.condition.mockResolvedValue(reference);
  source.profiles.mockResolvedValue([{ ...base, formats: ["제품 리뷰"] }]);
  const input = form({
    format: "제품 리뷰",
    conditionRequestId: reference.id,
    conditionRevision: "1",
    conditionSourceVersion: reference.sourceVersion,
  });
  const result = await recommendCreators({}, input);
  expect(result.registered?.[0]).toMatchObject({ score: 100, coverage: 65 });
  expect(result.brief?.confirmedSource).toEqual(reference);
  expect(source.condition).toHaveBeenCalledOnce();
  source.profiles.mockClear();
  source.directory.mockClear();
  source.condition.mockRejectedValue(Error("stale"));
  expect((await recommendCreators({}, input)).error).toBeTruthy();
  expect(source.profiles).not.toHaveBeenCalled();
  expect(source.directory).not.toHaveBeenCalled();
  source.role = "creator";
  source.condition.mockClear();
  expect((await recommendCreators({}, input)).error).toBeTruthy();
  expect(source.condition).not.toHaveBeenCalled();
});
it("refuses partial/forged confirmation and unsupported formats while leaving manual input usable", async () => {
  const invalid: Record<string, string>[] = [
    { conditionRequestId: "forged" },
    { conditionRevision: "1" },
    { format: "inferred" },
  ];
  for (const extra of invalid) {
    expect((await recommendCreators({}, form(extra))).error).toBeTruthy();
  }
  expect(source.profiles).not.toHaveBeenCalled();
  expect((await recommendCreators({}, form())).registered).toHaveLength(1);
});
it("requires a matching category, ignores budget, and excludes demo/unpublished/unavailable/wrong-platform candidates", async () => {
  source.profiles.mockResolvedValue([
    base,
    { ...base, seed_id: "pricey", price_min_krw: 90000000 },
    { ...base, seed_id: "category", categories: ["테크"] },
    { ...base, seed_id: "demo", is_demo: true },
    { ...base, seed_id: "private", published: false },
    { ...base, seed_id: "off", is_available: false },
    { ...base, seed_id: "platform", platforms: ["instagram"] },
  ]);
  const result = await recommendCreators({}, form());
  expect(result.registered?.map((x) => x.id).sort()).toEqual([base.seed_id, "pricey"].sort());
  expect(result.brief?.policy).toEqual({ category: "hard", budget: "soft", unknown: "hold" });
  expect(result.registered?.[0]).toMatchObject({ status: "eligible", score: 100 });
  expect(source.directory.mock.calls[0][1].get("yt-topic")).toBe("음식");
});
it("holds profiles with an unknown category behind confirmed candidates", async () => {
  source.profiles.mockResolvedValue([
    { ...base, seed_id: "missing", categories: [], price_min_krw: null },
    base,
  ]);
  const held = await recommendCreators({}, form());
  expect(held.registered?.map((x) => [x.id, x.status])).toEqual([
    [base.seed_id, "eligible"],
    ["missing", "hold"],
  ]);
  expect(held.registered?.[1].reasons).toContain("분야 미확인");
});
it("puts verified creators first and includes labelled verified example profiles", async () => {
  const example = { ...base, seed_id: "c-example", is_demo: true, name: "예시 인증" };
  const plain = { ...base, seed_id: "plain-profile", name: "일반 등록" };
  source.profiles.mockResolvedValue([plain, example, { ...base, seed_id: "c-demo-unverified", is_demo: true }]);
  source.capabilities.mockImplementation(async (name: string) =>
    name === "creator_service_badges"
      ? { data: { "c-example": { verified: true } }, error: null }
      : { data: [], error: null },
  );
  const result = await recommendCreators({}, form());
  expect(result.registered?.map((x) => x.id)).toEqual(["c-example", "plain-profile"]);
  expect(result.registered?.[0]).toMatchObject({ verified: true, example: true });
});
it("ranks public channels by product and audience keywords and sends only safe keywords to the AI request", async () => {
  const channel = (id: string, title: string, subs: number, videos: string[] = []) => ({
    channel_id: id, title, subscriber_count: subs, creator_id: null, fetched_at: "2026-12-01T00:00:00Z",
    videos: videos.map((t, i) => ({ id: String(i).padStart(11, "x"), title: t, publishedAt: "2026-12-01T00:00:00Z" })),
    metadata: { description: "" },
  });
  source.profiles.mockResolvedValue([]);
  source.directory.mockResolvedValue({
    items: [channel("UCbig", "큰 채널", 900000), channel("UCmatch", "운동 간식 연구소", 1000, ["단백질 스낵 먹어보기"]), channel("UCother", "여행 기록", 5000)],
    total: 3, nextCursor: null, version: 1,
  });
  const rpc = vi.fn(async () => ({ data: "11111111-1111-4111-8111-111111111111", error: null }));
  source.db = { rpc };
  const result = await recommendCreators({}, form({ product: "저당 단백질 스낵", audience: "운동하는 사람" }));
  expect(result.channels?.map((c) => c.channel_id)[0]).toBe("UCmatch");
  expect(result.channelHits?.UCmatch).toEqual(expect.arrayContaining(["단백질", "스낵"]));
  const args = rpc.mock.calls[0] as unknown as [string, { p_keywords: Record<string, string[]>; p_budget: number }];
  expect(args[0]).toBe("brand_recommendation_create");
  expect(args[1].p_keywords.UCmatch.length).toBeGreaterThan(0);
  expect(args[1].p_keywords.UCmatch.every((word) => /^[가-힣A-Za-z]/.test(word))).toBe(true);
  expect(args[1].p_budget).toBe(100000000);
  source.db = {};
});
it("supports alternative selected categories and never invents audience data or performance metrics", async () => {
  source.profiles.mockResolvedValue([{ ...base, categories: ["게임"] }]);
  const result = await recommendCreators({}, form({ category: "테크·게임" }));
  expect(result.registered).toHaveLength(1);
  expect(result.registered?.[0].missing).toEqual(
    expect.arrayContaining(["타깃 고객", "기간별 평균 조회수"]),
  );
});
it("keeps manual recommendations usable when public source fails and rejects an unknown category before reads", async () => {
  source.directory.mockRejectedValue(Error("unavailable"));
  expect((await recommendCreators({}, form())).registered).toHaveLength(1);
  expect((await recommendCreators({}, form())).incomplete).toBe(true);
  source.profiles.mockClear();
  source.directory.mockClear();
  expect((await recommendCreators({}, form({ category: "없는분야" }))).error).toBeTruthy();
  expect(source.profiles).not.toHaveBeenCalled();
  expect(source.directory).not.toHaveBeenCalled();
});

it("spends the shared search budget before any directory or capability work", async () => {
  source.budget.mockResolvedValue("요청이 많습니다. 30초 후 다시 시도해주세요");
  const state = await recommendCreators({}, form());
  expect(state.error).toMatch(/요청이 많습니다/);
  expect(source.budget).toHaveBeenCalledWith("search");
  expect(source.profiles).not.toHaveBeenCalled();
  expect(source.directory).not.toHaveBeenCalled();
});
