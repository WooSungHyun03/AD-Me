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
  return parsed.success ? `/campaigns/stock/${parsed.data}.webp` : null;
}

const photoCredits: Record<z.infer<typeof campaignImageKey>, { author: string; href: string }> = {
  beauty: { author: "ibnu ihza", href: "https://unsplash.com/photos/cosmetic-serums-and-gels-on-a-soft-background-Sj1I3y550VA" },
  fashion: { author: "Haberdoedas", href: "https://unsplash.com/photos/clothes-hanging-on-a-rack-outside-a-shop-q0EhG0u07z8" },
  food: { author: "Cosmin Ursea", href: "https://unsplash.com/photos/a-bowl-of-granola-with-strawberries-and-yogurt-4i756gs8rWE" },
  tech: { author: "Mert Kahveci", href: "https://unsplash.com/photos/a-desk-with-a-laptop-keyboard-monitor-and-other-items-on-it-RFOI1WoTbKU" },
  fitness: { author: "Palak Pitroda", href: "https://unsplash.com/photos/modern-gym-with-treadmills-and-exercise-equipment-M60S0E3XuM8" },
  travel: { author: "Marissa Grootes", href: "https://unsplash.com/photos/open-suitcase-with-travel-essentials-and-hat-TVllFyGaLEA" },
  home: { author: "Sou Jest", href: "https://unsplash.com/photos/a-potted-plant-sits-on-a-table-by-a-window-YeM1Kkxo50o" },
  education: { author: "Fiona Murray-deGraaff", href: "https://unsplash.com/photos/a-notepad-sitting-on-top-of-a-laptop-computer-next-to-a-keyboard-91fyuCdgtsM" },
};

export function campaignPhotoCredit(key: unknown) {
  const parsed = campaignImageKey.safeParse(key);
  return parsed.success ? photoCredits[parsed.data] : null;
}
