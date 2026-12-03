import { notFound } from "next/navigation";
import { z } from "zod";
import { privateActivityAllowed } from "@/lib/private-activity";
import { supabase } from "@/lib/supabase";
import { jobsSchema } from "@/app/jobs/model";
import { PrivateCampaignApplication } from "@/components/private-campaign-application";
import { CampaignShowcaseDetail } from "@/components/campaign-showcase-detail";
import "../../../features.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "캠페인 상세",
  robots: { index: false, follow: false },
};
export default async function PrivateCampaign({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await privateActivityAllowed())) notFound();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const db = await supabase();
  const { data, error } = await db.rpc("marketplace_board", { p_id: id.data });
  const rows = jobsSchema.safeParse(data);
  if (error || !rows.success) throw Error("캠페인을 불러오지 못했습니다");
  const campaign = rows.data.find(
    (row) => row.id === id.data && row.is_example,
  );
  if (!campaign) notFound();
  const { data: application, error: applicationError } = await db
    .from("private_campaign_applications")
    .select("pitch,status,channel_snapshot")
    .eq("campaign_id", campaign.id)
    .maybeSingle();
  if (applicationError) throw Error("지원 정보를 불러오지 못했습니다");
  const { data: storedFiles } = application ? await db.from("application_files").select("id,original_name,mime").eq("campaign_id", campaign.id).is("proposal_id", null).eq("private_owner_id", (await db.auth.getUser()).data.user?.id) : { data: [] };
  const { data: channels } = await db.rpc("ops_own_channels");
  const channel = Array.isArray(channels) ? (channels as {verified?:boolean;consent?:boolean;channel_name:string;avatar?:string;subscribers?:number;url:string}[]).find((item)=>item.consent && item.channel_name && item.url) : undefined;
  return (
    <section className="figma-width figma-campaign-detail private-activity">
      <CampaignShowcaseDetail campaign={campaign}>
        <PrivateCampaignApplication
          campaignId={campaign.id}
          initial={application}
          channel={channel ?? null}
          files={(storedFiles ?? []).map((f) => ({ id: f.id, name: f.original_name, mime: f.mime, url: `/api/application-files/${f.id}` }))}
        />
      </CampaignShowcaseDetail>
    </section>
  );
}
