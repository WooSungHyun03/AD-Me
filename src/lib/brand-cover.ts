import { campaignCover, campaignPhotoCredit, type campaignImageKey } from "./campaign-showcase";
import type { z } from "zod";

type Key = z.infer<typeof campaignImageKey>;

const byName: Record<string, Key> = {
  "모브 스킨 스튜디오": "beauty", "위브 린넨": "fashion", "오트모닝": "food", "키랩 데스크": "tech", "플로우 웰니스": "fitness",
  "캐리데이": "travel", "포즈 라이트": "home", "노트플랜": "education", "아침결 커피": "coffee", "멍냥 산책소": "pet",
  "느린숲 캠핑": "camping", "오늘의 팬": "kitchen", "잔향 공방": "perfume", "온빛 아이웨어": "eyewear", "발걸음 러닝랩": "running",
  "플레이모먼트": "gaming", "새벽오븐 베이커리": "bakery", "둘레바퀴": "bicycle", "하루옷장": "apparel", "과수원 한그릇": "fruit",
};
const byIndustry: Array<[RegExp, Key]> = [
  [/푸드|음식|식품|요리/, "food"], [/뷰티|화장|스킨/, "beauty"], [/패션|의류/, "fashion"], [/테크|IT|전자/, "tech"],
  [/운동|피트니스|헬스/, "fitness"], [/여행|레저/, "travel"], [/게임/, "gaming"], [/교육|학습/, "education"], [/반려|펫/, "pet"],
  [/리빙|인테리어|가구/, "home"], [/커피|카페/, "coffee"],
];

/** Licensed stock photo for a company: by name first, then by industry. The photo is atmosphere, never the product itself. */
export function brandCover(name: string, industry = ""): { src: string; key: Key } | null {
  const key = byName[name] ?? byIndustry.find(([pattern]) => pattern.test(industry))?.[1];
  const src = key ? campaignCover(key) : null;
  return key && src ? { src, key } : null;
}

export const brandPhotoCredit = (key: Key) => campaignPhotoCredit(key);
