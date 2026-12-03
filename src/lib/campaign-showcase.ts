import { z } from "zod";

export const campaignImageKey = z.enum([
  "beauty",
  "fashion",
  "food",
  "tech",
  "fitness",
  "travel",
  "home",
  "education",
  "coffee",
  "pet",
  "camping",
  "kitchen",
  "perfume",
  "eyewear",
  "running",
  "gaming",
  "bakery",
  "bicycle",
  "apparel",
  "fruit",
]);
const items = z.array(z.string().min(1).max(1000)).min(1).max(12);
export const campaignStorySchema = z.strictObject({
  introduction: z.string().min(1).max(2000),
  requirements: items,
  guide: items,
  deliverables: items,
  timeline: items,
  application: z.string().min(1).max(1000),
});
export function campaignCover(key: unknown) {
  const parsed = campaignImageKey.safeParse(key);
  if (!parsed.success) return null;
  // Replaced photos get a new file name so image caches cannot serve the old one.
  const replaced = ["fashion", "food", "home", "fitness"].includes(parsed.data);
  return `/campaigns/stock/${parsed.data}${replaced ? "-2" : ""}.webp`;
}

const openLicense = { label: "CC0 퍼블릭 도메인" };
const photoCredits: Record<
  z.infer<typeof campaignImageKey>,
  { author: string; href: string; label?: string }
> = {
  beauty: { author: "Unsplash · ibnu ihza", href: "https://unsplash.com/photos/cosmetic-serums-and-gels-on-a-soft-background-Sj1I3y550VA" },
  fashion: { author: "rawpixel", href: "https://www.rawpixel.com/image/3302726/free-photo-image-handbag-accessory-apparel", ...openLicense },
  food: { author: "rawpixel", href: "https://www.rawpixel.com/image/5911411/image-public-domain-plant-fruit", ...openLicense },
  tech: { author: "Unsplash · Mert Kahveci", href: "https://unsplash.com/photos/a-desk-with-a-laptop-keyboard-monitor-and-other-items-on-it-RFOI1WoTbKU" },
  fitness: { author: "rawpixel", href: "https://www.rawpixel.com/image/9657877/image-face-people-public-domain", ...openLicense },
  travel: { author: "Unsplash · Marissa Grootes", href: "https://unsplash.com/photos/open-suitcase-with-travel-essentials-and-hat-TVllFyGaLEA" },
  home: { author: "StockSnap · Chuttersnap", href: "https://stocksnap.io/photo/book-table-Z33HMFDOF9", ...openLicense },
  education: { author: "Unsplash · Fiona Murray-deGraaff", href: "https://unsplash.com/photos/a-notepad-sitting-on-top-of-a-laptop-computer-next-to-a-keyboard-91fyuCdgtsM" },
  coffee: { author: "StockSnap · Burst", href: "https://stocksnap.io/photo/pouring-morning-FJJL3EKUR2", ...openLicense },
  pet: { author: "rawpixel", href: "https://www.rawpixel.com/image/8809346/photo-image-face-flower-plant", ...openLicense },
  camping: { author: "StockSnap · Julian Bialowas", href: "https://stocksnap.io/photo/camping-tent-177F2EBDDC", ...openLicense },
  kitchen: { author: "StockSnap · ela haney", href: "https://stocksnap.io/photo/food-cook-R09NTYYS4U", ...openLicense },
  perfume: { author: "StockSnap · Jessica Weiller", href: "https://stocksnap.io/photo/perfume-bottle-0BZ1W3NNQK", ...openLicense },
  eyewear: { author: "StockSnap · Dave Meier", href: "https://stocksnap.io/photo/sunglasses-blue-YUJAISV8PW", ...openLicense },
  running: { author: "StockSnap · JESHOOTS.com", href: "https://stocksnap.io/photo/running-shoes-645GI8G1W4", ...openLicense },
  gaming: { author: "rawpixel", href: "https://www.rawpixel.com/image/5922016/photo-image-public-domain-free-game", ...openLicense },
  bakery: { author: "StockSnap · Krzysztof%20Puszczy%u0144ski", href: "https://stocksnap.io/photo/bread-baguette-9J9OUZYDZ3", ...openLicense },
  bicycle: { author: "StockSnap · Alisa Anton", href: "https://stocksnap.io/photo/bicycle-bike-Y2KCFMGHD1", ...openLicense },
  apparel: { author: "rawpixel", href: "https://www.rawpixel.com/image/3283850/free-photo-image-clothes-closet-dressing-room", ...openLicense },
  fruit: { author: "StockSnap · Healthy Living", href: "https://stocksnap.io/photo/healthy-fruit-Q0ZBYNJA8Q", ...openLicense },
};

export function campaignPhotoCredit(key: unknown) {
  const parsed = campaignImageKey.safeParse(key);
  return parsed.success ? photoCredits[parsed.data] : null;
}
