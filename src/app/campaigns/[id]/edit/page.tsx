import { notFound, redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { CampaignForm } from "@/components/campaign-form";
import { teamPageSchema } from "@/lib/teams";

async function isTeamMember(teamId: string | null) {
  if (!teamId) return false;
  const { data, error } = await (await supabase()).rpc("team_page");
  if (error) return false;
  const teams = teamPageSchema.safeParse(data);
  return teams.success && teams.data.some((t) => t.id === teamId);
}
export default async function Edit({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const db = await supabase();
  const { data } = await db
    .from("campaigns")
    .select("id,brief,status,recruit_until,capacity,owner_id,team_id")
    .eq("id", id)
    .maybeSingle();
  // Published campaigns are readable by everyone; only the owner or a member of the linked team may edit.
  if (
    !data ||
    (data.owner_id !== user.id && !(await isTeamMember(data.team_id)))
  )
    notFound();
  return (
    <section className="wrap">
      <span className="eyebrow">Refine your brief</span>
      <h1 className="page-title">다음 협업을 더 구체적으로.</h1>
      <p>공개 상태와 브리프를 변경할 수 있습니다. 제안 이력은 유지됩니다.</p>
      <CampaignForm
        id={id}
        initial={{
          ...data.brief,
          status: data.status,
          recruit_until: data.recruit_until,
          capacity: data.capacity,
        }}
      />
    </section>
  );
}
