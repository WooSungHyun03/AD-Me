import Image from "next/image";
import {
  Apple, Bike, Building2, Coffee, CookingPot, Croissant, Dumbbell, FlaskConical, Footprints, Gamepad2,
  Glasses, Keyboard, LampDesk, Luggage, NotebookPen, PawPrint, Shirt, Sparkles, Store, Tent, Wheat,
  type LucideIcon,
} from "lucide-react";
import { brandIdentity, brandLogoPath, brandWordmarkPath, displayBrandName } from "@/lib/brand-identity";

// Profile mark for advertisers without an uploaded logo: an icon for the business, never a letter.
const byBrand: Record<string, LucideIcon> = {
  "모브 스킨 스튜디오": Sparkles, "위브 린넨": Shirt, "오트모닝": Wheat, "키랩 데스크": Keyboard, "플로우 웰니스": Dumbbell,
  "캐리데이": Luggage, "포즈 라이트": LampDesk, "노트플랜": NotebookPen, "아침결 커피": Coffee, "멍냥 산책소": PawPrint,
  "느린숲 캠핑": Tent, "오늘의 팬": CookingPot, "잔향 공방": FlaskConical, "온빛 아이웨어": Glasses, "발걸음 러닝랩": Footprints,
  "플레이모먼트": Gamepad2, "새벽오븐 베이커리": Croissant, "둘레바퀴": Bike, "하루옷장": Shirt, "과수원 한그릇": Apple,
};
const byIndustry: [RegExp, LucideIcon][] = [
  [/푸드|음식|식품|요리/, CookingPot], [/뷰티|화장|스킨/, Sparkles], [/패션|의류/, Shirt], [/테크|IT|전자/, Keyboard],
  [/운동|피트니스|헬스/, Dumbbell], [/여행|레저/, Luggage], [/게임/, Gamepad2], [/교육|학습/, NotebookPen], [/반려|펫/, PawPrint],
];
const palette = [["#efe9fd", "#6a4bc4"], ["#e8f4ff", "#2b6cb0"], ["#fff1e6", "#b4570f"], ["#e9f8ef", "#25794a"], ["#fdebf3", "#b0396b"], ["#fff8dc", "#8a6d00"]];

export function BrandMark({ name: rawName, industry = "", size = 64, logoSrc }: { name: string; industry?: string; size?: number; logoSrc?: string | null }) {
  const name = displayBrandName(rawName);
  const style = { width: size, height: size, borderRadius: Math.round(size * 0.28) };
  // An uploaded logo wins; otherwise the original generated logo of the example company.
  const logo = logoSrc || brandLogoPath(rawName);
  if (logo)
    return <Image className="brand-mark" unoptimized src={logo} width={size} height={size} alt={`${name} 로고`} style={{ ...style, objectFit: "cover" }} />;
  const Icon = byBrand[brandIdentity(rawName)?.legacy ?? rawName] ?? byIndustry.find(([pattern]) => pattern.test(industry))?.[1] ?? (industry ? Store : Building2);
  const [background, color] = palette[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % palette.length];
  return (
    <span className="brand-mark" style={{ ...style, background, color }} role="img" aria-label={`${name} 프로필 아이콘`}>
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.8} aria-hidden="true" />
    </span>
  );
}

/** Wide logo lockup of an example company; renders nothing for companies without one. */
export function BrandWordmark({ name: rawName, height = 56 }: { name: string; height?: number }) {
  const src = brandWordmarkPath(rawName);
  if (!src) return null;
  const width = Math.round(height * (264 / 88));
  return <Image className="brand-wordmark" unoptimized src={src} width={width} height={height} alt={`${displayBrandName(rawName)} 로고`} style={{ width: "auto", height }} />;
}
