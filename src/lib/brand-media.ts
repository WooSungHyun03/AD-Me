// Reference photography for the curated advertisers (sources: docs/licenses/stock-images.json).
// Other advertisers keep their monogram; their own logo upload is handled separately.
export type BrandMedia = { src: string; alt: string };
const covers: Record<string, string> = {
  "모브 스킨 스튜디오": "beauty",
  "위브 린넨": "fashion",
  "오트모닝": "food",
  "키랩 데스크": "tech",
  "플로우 웰니스": "fitness",
  "캐리데이": "travel",
  "포즈 라이트": "home",
  "노트플랜": "education",
  "아침결 커피": "coffee",
  "멍냥 산책소": "pet",
  "느린숲 캠핑": "camping",
  "오늘의 팬": "kitchen",
  "잔향 공방": "perfume",
  "온빛 아이웨어": "eyewear",
  "발걸음 러닝랩": "running",
  "플레이모먼트": "gaming",
  "새벽오븐 베이커리": "bakery",
  "둘레바퀴": "bicycle",
  "하루옷장": "apparel",
  "과수원 한그릇": "fruit",
};
export function brandCover(
  brandName: string,
  industry: string,
): BrandMedia | null {
  const key = Object.hasOwn(covers, brandName) ? covers[brandName] : null;
  return key
    ? { src: `/brands/${key}.webp`, alt: `${industry} 분야 분위기 사진` }
    : null;
}
