import Image from "next/image";
import { Building2, Dumbbell, Gamepad2, Keyboard, Luggage, NotebookPen, PawPrint, Shirt, Sparkles, Store, CookingPot, type LucideIcon } from "lucide-react";
import { brandLogoPath, displayBrandName } from "@/lib/brand-identity";

// Profile mark for advertisers without an uploaded logo: an icon for the business, never a letter.
const byIndustry: [RegExp, LucideIcon][] = [
  [/푸드|음식|식품|요리/, CookingPot], [/뷰티|화장|스킨/, Sparkles], [/패션|의류/, Shirt], [/테크|IT|전자/, Keyboard],
  [/운동|피트니스|헬스/, Dumbbell], [/여행|레저/, Luggage], [/게임/, Gamepad2], [/교육|학습/, NotebookPen], [/반려|펫/, PawPrint],
];
const palette = [["#efe9fd", "#6a4bc4"], ["#e8f4ff", "#2b6cb0"], ["#fff1e6", "#b4570f"], ["#e9f8ef", "#25794a"], ["#fdebf3", "#b0396b"], ["#fff8dc", "#8a6d00"]];

export function BrandMark({ name: rawName, industry = "", size = 64, logoSrc }: { name: string; industry?: string; size?: number; logoSrc?: string | null }) {
  const name = displayBrandName(rawName);
  const style = { width: size, height: size, borderRadius: Math.round(size * 0.28) };
  // An uploaded logo wins; otherwise the brand's own logo from public/brand-logos.
  const logo = logoSrc || brandLogoPath(rawName);
  if (logo)
    return <Image className="brand-mark" unoptimized src={logo} width={size} height={size} alt={`${name} 로고`} style={{ ...style, objectFit: "contain", background: "#fff" }} />;
  const Icon = byIndustry.find(([pattern]) => pattern.test(industry))?.[1] ?? (industry ? Store : Building2);
  const [background, color] = palette[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % palette.length];
  return (
    <span className="brand-mark" style={{ ...style, background, color }} role="img" aria-label={`${name} 프로필 아이콘`}>
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.8} aria-hidden="true" />
    </span>
  );
}

