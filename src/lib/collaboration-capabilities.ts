import { z } from "zod";
export const capabilitySchema = z
  .array(
    z.strictObject({
      id: z.string().min(1).max(100),
      verified: z.boolean(),
      contactAvailable: z.boolean(),
    }),
  )
  .max(200);
export type CollaborationCapability = z.infer<typeof capabilitySchema>[number];
// Relevance and hard eligibility remain primary. Connected, verified profiles win equal-fit ties only.
export function prioritizeConnectable<
  T extends { creatorId: string; score: number | null; status: string },
>(rows: T[], capabilities: Map<string, CollaborationCapability>) {
  return rows
    .map((value, index) => ({ value, index }))
    .sort((a, b) => {
      const eligible =
        Number(b.value.status === "eligible") -
        Number(a.value.status === "eligible");
      if (eligible) return eligible;
      const score = (b.value.score ?? -1) - (a.value.score ?? -1);
      if (score) return score;
      const ac = capabilities.get(a.value.creatorId),
        bc = capabilities.get(b.value.creatorId);
      return (
        Number(bc?.contactAvailable === true) -
          Number(ac?.contactAvailable === true) ||
        Number(bc?.verified === true) - Number(ac?.verified === true) ||
        a.index - b.index
      );
    })
    .map((x) => x.value);
}
