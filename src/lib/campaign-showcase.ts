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
  return parsed.success ? `/campaigns/showcase/${parsed.data}-v1.webp` : null;
}
