// App-level identity layer for the advertisers. The database now stores the real company names; the earlier
// placeholder names (the `legacy` column) are still translated so old links, searches and cached text keep
// working. Once nothing refers to the placeholders every function is a no-op.

export type BrandIdentity = {
  /** Placeholder name that older rows, links and searches may still use. */
  legacy: string;
  /** Name shown in the product (the brand's real Korean name). */
  name: string;
  /** Registered company name, shown in the company facts. */
  legalName: string;
  /** English company name, shown next to the legal name. */
  english: string;
  /** File stem under public/brand-logos. */
  slug: string;
};

const row = (legacy: string, name: string, legalName: string, english: string, slug: string): BrandIdentity => ({ legacy, name, legalName, english, slug });

/** Advertisers added later were stored under their real names from the start, so the legacy name is the name. */
const same = (name: string, legalName: string, english: string, slug: string): BrandIdentity => ({ legacy: name, name, legalName, english, slug });

/** Companies whose official logo could not be obtained at usable quality; they show the industry icon instead. */
const withoutLogo: ReadonlySet<string> = new Set(["romand", "binggrae", "cuckoo", "korean-air", "ohouse"]);

export const brandIdentities: readonly BrandIdentity[] = [
  row("다온코스메틱", "이니스프리", "주식회사 이니스프리", "innisfree Corporation", "innisfree"),
  row("소담패브릭", "무신사 스탠다드", "주식회사 무신사", "MUSINSA Co., Ltd.", "musinsa-standard"),
  row("한결푸드", "오뚜기", "주식회사 오뚜기", "OTTOGI Co., Ltd.", "ottogi"),
  row("에이치원테크", "삼성전자", "삼성전자주식회사", "Samsung Electronics Co., Ltd.", "samsung-electronics"),
  row("바른핏헬스", "안다르", "주식회사 안다르", "ANDAR Co., Ltd.", "andar"),
  row("가온트래블", "야놀자", "주식회사 야놀자", "Yanolja Co., Ltd.", "yanolja"),
  row("루미노리빙", "한샘", "주식회사 한샘", "Hanssem Co., Ltd.", "hanssem"),
  row("스터디온", "클래스101", "주식회사 클래스101", "CLASS101 Inc.", "class101"),
  row("다린커피로스터스", "이디야커피", "주식회사 이디야", "EDIYA Co., Ltd.", "ediya-coffee"),
  row("포근펫케어", "펫프렌즈", "주식회사 펫프렌즈", "Pet Friends Inc.", "petfriends"),
  row("솔숲아웃도어", "블랙야크", "주식회사 비와이엔블랙야크", "BYN Blackyak Co., Ltd.", "blackyak"),
  row("도담키친웨어", "락앤락", "주식회사 락앤락", "LOCK&LOCK Co., Ltd.", "locknlock"),
  row("향온퍼퓸", "탬버린즈", "주식회사 아이아이컴바인드", "IICOMBINED Co., Ltd.", "tamburins"),
  row("루센아이웨어", "젠틀몬스터", "주식회사 아이아이컴바인드", "IICOMBINED Co., Ltd.", "gentlemonster"),
  row("스텝업스포츠", "휠라", "휠라코리아 주식회사", "FILA Korea Ltd.", "fila"),
  row("모먼트게임즈", "넥슨", "주식회사 넥슨코리아", "NEXON Korea Corporation", "nexon"),
  row("밀온베이커리", "파리바게뜨", "주식회사 파리크라상", "PARIS CROISSANT Co., Ltd.", "paris-baguette"),
  row("페달링크모빌리티", "삼천리자전거", "주식회사 삼천리자전거", "Samchully Bicycle Co., Ltd.", "samchuly"),
  row("모던로브어패럴", "스파오", "주식회사 이랜드월드", "E-LAND WORLD Ltd.", "spao"),
  row("청과담농원", "마켓컬리", "컬리 주식회사", "Kurly Inc.", "kurly"),
  same("라네즈", "주식회사 아모레퍼시픽", "Amorepacific Corporation", "laneige"),
  same("설화수", "주식회사 아모레퍼시픽", "Amorepacific Corporation", "sulwhasoo"),
  same("롬앤", "주식회사 아이패밀리에스씨", "I'M FAMILY SC Co., Ltd.", "romand"),
  same("마몽드", "주식회사 아모레퍼시픽", "Amorepacific Corporation", "mamonde"),
  same("농심", "주식회사 농심", "NONGSHIM Co., Ltd.", "nongshim"),
  same("풀무원", "풀무원 주식회사", "Pulmuone Co., Ltd.", "pulmuone"),
  same("오리온", "주식회사 오리온", "ORION Corporation", "orion"),
  same("롯데웰푸드", "롯데웰푸드 주식회사", "Lotte Wellfood Co., Ltd.", "lotte-wellfood"),
  same("빙그레", "주식회사 빙그레", "Binggrae Co., Ltd.", "binggrae"),
  same("하림", "주식회사 하림", "Harim Co., Ltd.", "harim"),
  same("CJ제일제당", "CJ제일제당 주식회사", "CJ CheilJedang Corporation", "cj-cheiljedang"),
  same("동원F&B", "동원에프앤비 주식회사", "Dongwon F&B Co., Ltd.", "dongwon-fnb"),
  same("스타벅스 코리아", "주식회사 에스씨케이컴퍼니", "SCK Company Co., Ltd.", "starbucks-korea"),
  same("투썸플레이스", "주식회사 투썸플레이스", "A TWOSOME PLACE Co., Ltd.", "twosome-place"),
  same("컴포즈커피", "주식회사 컴포즈커피", "Compose Coffee Co., Ltd.", "compose-coffee"),
  same("배달의민족", "주식회사 우아한형제들", "Woowa Brothers Corp.", "baemin"),
  same("LG전자", "주식회사 엘지전자", "LG Electronics Inc.", "lg-electronics"),
  same("카카오", "주식회사 카카오", "Kakao Corp.", "kakao"),
  same("네이버", "네이버 주식회사", "NAVER Corporation", "naver"),
  same("토스", "주식회사 비바리퍼블리카", "Viva Republica Inc.", "toss"),
  same("당근", "주식회사 당근마켓", "Danggeun Market Inc.", "daangn"),
  same("오늘의집", "주식회사 버킷플레이스", "Bucketplace Co., Ltd.", "ohouse"),
  same("쏘카", "쏘카 주식회사", "SOCAR Co., Ltd.", "socar"),
  same("쿠팡", "쿠팡 주식회사", "Coupang Corp.", "coupang"),
  same("직방", "주식회사 직방", "Zigbang Co., Ltd.", "zigbang"),
  same("제주항공", "주식회사 제주항공", "Jeju Air Co., Ltd.", "jeju-air"),
  same("에어부산", "주식회사 에어부산", "Air Busan Co., Ltd.", "air-busan"),
  same("대한항공", "주식회사 대한항공", "Korean Air Lines Co., Ltd.", "korean-air"),
  same("마이리얼트립", "주식회사 마이리얼트립", "MYREALTRIP Inc.", "myrealtrip"),
  same("롯데호텔", "주식회사 호텔롯데", "Hotel Lotte Co., Ltd.", "lotte-hotel"),
  same("젝시믹스", "주식회사 브랜드엑스코퍼레이션", "BRANDX Corporation", "xexymix"),
  same("네파", "네파 주식회사", "NEPA Co., Ltd.", "nepa"),
  same("코베아", "주식회사 코베아", "KOVEA Co., Ltd.", "kovea"),
  same("넷마블", "넷마블 주식회사", "Netmarble Corporation", "netmarble"),
  same("크래프톤", "주식회사 크래프톤", "KRAFTON, Inc.", "krafton"),
  same("엔씨소프트", "주식회사 엔씨소프트", "NCSOFT Corporation", "ncsoft"),
  same("컴투스", "주식회사 컴투스", "Com2uS Corporation", "com2us"),
  same("메가스터디", "메가스터디교육 주식회사", "Megastudy Edu Co., Ltd.", "megastudy"),
  same("야나두", "주식회사 야나두", "Yanadoo Inc.", "yanadoo"),
  same("교보문고", "주식회사 교보문고", "Kyobo Book Centre Co., Ltd.", "kyobo-book"),
  same("쿠쿠", "쿠쿠전자 주식회사", "CUCKOO Electronics Co., Ltd.", "cuckoo"),
  same("코웨이", "코웨이 주식회사", "Coway Co., Ltd.", "coway"),
  same("일룸", "주식회사 일룸", "ILOOM Co., Ltd.", "iloom"),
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
  return identity && !withoutLogo.has(identity.slug) ? `/brand-logos/${identity.slug}.png` : null;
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
