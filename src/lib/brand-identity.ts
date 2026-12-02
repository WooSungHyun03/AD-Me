// App-level identity layer for the example advertisers. The database still stores the first placeholder
// names; every display surface maps them to realistic company names here. Once the database holds the new
// names (docs/handoff/pending-sql/20261202900008_rename_example_advertisers.sql) every function is a no-op.

export type BrandIdentity = {
  /** Name currently stored in the database. */
  legacy: string;
  /** Name shown in the product. */
  name: string;
  /** Registered company name, shown in the company facts. */
  legalName: string;
  /** English company name, shown next to the legal name. */
  english: string;
  /** File stem under public/brand-logos. */
  slug: string;
};

const row = (legacy: string, name: string, legalName: string, english: string, slug: string): BrandIdentity => ({ legacy, name, legalName, english, slug });

export const brandIdentities: readonly BrandIdentity[] = [
  row("모브 스킨 스튜디오", "다온코스메틱", "주식회사 다온코스메틱", "Daon Cosmetic Co., Ltd.", "daon-cosmetic"),
  row("위브 린넨", "소담패브릭", "소담패브릭㈜", "Sodam Fabric Inc.", "sodam-fabric"),
  row("오트모닝", "한결푸드", "㈜한결푸드", "Hangyeol Food Co., Ltd.", "hangyeol-food"),
  row("키랩 데스크", "에이치원테크", "주식회사 에이치원테크", "H1 Tech Co., Ltd.", "h1-tech"),
  row("플로우 웰니스", "바른핏헬스", "바른핏헬스㈜", "BarunFit Health Inc.", "barunfit-health"),
  row("캐리데이", "가온트래블", "주식회사 가온트래블", "Gaon Travel Co., Ltd.", "gaon-travel"),
  row("포즈 라이트", "루미노리빙", "루미노리빙㈜", "Lumino Living Inc.", "lumino-living"),
  row("노트플랜", "스터디온", "주식회사 스터디온", "StudyOn Co., Ltd.", "studyon"),
  row("아침결 커피", "다린커피로스터스", "㈜다린커피로스터스", "Darin Coffee Roasters Co., Ltd.", "darin-coffee"),
  row("멍냥 산책소", "포근펫케어", "주식회사 포근펫케어", "Pogeun Petcare Co., Ltd.", "pogeun-petcare"),
  row("느린숲 캠핑", "솔숲아웃도어", "솔숲아웃도어㈜", "Solsup Outdoor Inc.", "solsup-outdoor"),
  row("오늘의 팬", "도담키친웨어", "주식회사 도담키친웨어", "Dodam Kitchenware Co., Ltd.", "dodam-kitchenware"),
  row("잔향 공방", "향온퍼퓸", "㈜향온퍼퓸", "Hyangon Perfume Co., Ltd.", "hyangon-perfume"),
  row("온빛 아이웨어", "루센아이웨어", "주식회사 루센아이웨어", "Lucen Eyewear Co., Ltd.", "lucen-eyewear"),
  row("발걸음 러닝랩", "스텝업스포츠", "스텝업스포츠㈜", "StepUp Sports Inc.", "stepup-sports"),
  row("플레이모먼트", "모먼트게임즈", "주식회사 모먼트게임즈", "Moment Games Co., Ltd.", "moment-games"),
  row("새벽오븐 베이커리", "밀온베이커리", "㈜밀온베이커리", "Milon Bakery Co., Ltd.", "milon-bakery"),
  row("둘레바퀴", "페달링크모빌리티", "주식회사 페달링크모빌리티", "PedalLink Mobility Co., Ltd.", "pedallink"),
  row("하루옷장", "모던로브어패럴", "㈜모던로브어패럴", "Modern Robe Apparel Co., Ltd.", "modernrobe"),
  row("과수원 한그릇", "청과담농원", "농업회사법인 ㈜청과담", "Cheonggwadam Farm Corp.", "cheonggwadam-farm"),
];

const byLegacy = new Map(brandIdentities.map((b) => [b.legacy, b]));
const byName = new Map(brandIdentities.map((b) => [b.name, b]));
// Longest first so a name that contains another is replaced whole.
const legacyOrder = [...brandIdentities].sort((a, b) => b.legacy.length - a.legacy.length);
const nameOrder = [...brandIdentities].sort((a, b) => b.name.length - a.name.length);

/** Identity for either the stored (old) or the new display name. */
export function brandIdentity(name: string | null | undefined): BrandIdentity | null {
  if (!name) return null;
  const key = name.trim();
  return byLegacy.get(key) ?? byName.get(key) ?? null;
}

export const displayBrandName = (name: string): string => byLegacy.get(name.trim())?.name ?? name;
/** Square avatar logo (emblem only). */
export const brandLogoPath = (name: string | null | undefined): string | null => {
  const identity = brandIdentity(name);
  return identity ? `/brand-logos/${identity.slug}.svg` : null;
};
/** Wide lockup (emblem + Korean name + English name) for company pages. */
export const brandWordmarkPath = (name: string | null | undefined): string | null => {
  const identity = brandIdentity(name);
  return identity ? `/brand-logos/${identity.slug}-wordmark.svg` : null;
};

/** Replaces stored names inside free text (titles, products, intros). */
export function brandizeText(text: string): string {
  let out = text;
  for (const b of legacyOrder) if (out.includes(b.legacy)) out = out.split(b.legacy).join(b.name);
  return out;
}

/** Applies brandizeText to every string inside a JSON-like value. */
export function brandizeDeep<T>(value: T): T {
  if (typeof value === "string") return brandizeText(value) as T;
  if (Array.isArray(value)) return value.map(brandizeDeep) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, brandizeDeep(v)])) as T;
  return value;
}

/** Stored name for a new display name; unknown names pass through. */
export const legacyBrandName = (name: string): string => byName.get(name.trim())?.legacy ?? name;

/**
 * Translates a search text typed with the new names into the stored names. A text that is only part of
 * exactly one new name (>= 2 characters) maps to that company; anything else is left alone.
 */
export function legacyQuery(text: string): string {
  let out = text;
  for (const b of nameOrder) if (out.includes(b.name)) out = out.split(b.name).join(b.legacy);
  if (out !== text) return out;
  const needle = text.trim().toLowerCase();
  if (needle.length < 2 || brandIdentities.some((b) => b.legacy.toLowerCase().includes(needle))) return text;
  const hits = brandIdentities.filter((b) => b.name.toLowerCase().includes(needle));
  return hits.length === 1 ? hits[0].legacy : text;
}

/** Same filters with the new names translated to the stored names (brand, query). */
export function legacyFilters<T extends { query?: string; brand?: string }>(filters: T): T {
  return {
    ...filters,
    ...(filters.query !== undefined && { query: legacyQuery(filters.query) }),
    ...(filters.brand !== undefined && { brand: legacyBrandName(filters.brand) }),
  };
}

type Reply = { data: unknown; error: unknown };
const empty = (data: unknown) => {
  const page = data as { total?: number; items?: unknown[] } | null;
  return !page || page.total === 0 || (Array.isArray(page.items) && page.items.length === 0);
};

/**
 * Runs a directory RPC with the stored names first; if that fails or finds nothing, runs the original
 * filters, so the lookup keeps working after the database holds the new names.
 */
export async function directoryQuery<F extends { query?: string; brand?: string }, R extends Reply>(
  call: (filters: F) => PromiseLike<R>,
  filters: F,
): Promise<R> {
  const legacy = legacyFilters(filters);
  if (legacy.query === filters.query && legacy.brand === filters.brand) return call(filters);
  const first = await call(legacy);
  if (!first.error && !empty(first.data)) return first;
  return call(filters);
}
