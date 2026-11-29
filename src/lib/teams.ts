import { z } from "zod";
// D071 free brand teams: the shape `team_page` returns, shared by the API and the settings panel.
const role = z.enum(["admin", "member"]);
export const teamPageSchema = z
  .array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      role,
      members: z.array(
        z.strictObject({
          id: z.uuid(),
          name: z.string(),
          role,
          self: z.boolean(),
        }),
      ),
      invites: z.array(
        z.strictObject({
          id: z.uuid(),
          email: z.string(),
          role,
          expiresAt: z.string(),
        }),
      ),
    }),
  )
  .max(5);
export type TeamPage = z.infer<typeof teamPageSchema>;
export const teamInviteSchema = z.strictObject({
  id: z.uuid(),
  token: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.string(),
});
export const TEAM_ROLE_LABEL = { admin: "관리자", member: "구성원" } as const;
