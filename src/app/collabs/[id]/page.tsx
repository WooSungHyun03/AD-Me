import { notFound } from "next/navigation";
import { configured, supabase, currentUser } from "@/lib/supabase";
import { StartChatButton } from "@/components/start-chat-button";
import { CollabOwnerControls } from "@/components/collab-owner-controls";
import { PostingLayout, PostingSections } from "@/components/posting-layout";
import { postingDetailsSchema } from "@/lib/posting-details";

const dday = (date: string) => {
  const days = Math.ceil((Date.parse(date + "T23:59:59+09:00") - Date.now()) / 86400000);
  return days < 0 ? "마감" : days === 0 ? "오늘 마감" : `D-${days}`;
};

export default async function CollabDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!configured()) notFound();
  const db = await supabase(),
    { data } = await db
      .from("creator_collabs")
      .select("id,title,description,categories,format,recruit_until,status,details")
      .eq("id", id)
      .maybeSingle();
  if (!data) notFound();
  const user = await currentUser();
  const [{ data: owned }, { data: poster }] = await Promise.all([
    user ? db.rpc("creator_collab_owned", { p_id: id }) : Promise.resolve({ data: false }),
    db.rpc("creator_collab_poster", { p_id: id }),
  ]);
  const details = postingDetailsSchema.safeParse(data.details ?? {});
  const open = data.status === "open" && dday(data.recruit_until) !== "마감";
  const who = (poster ?? {}) as { name?: string; ref?: string | null; verified?: boolean; hot?: boolean; example?: boolean };
  return (
    <PostingLayout
      backHref="/collabs"
      backLabel="크리에이터 협업"
      eyebrow="크리에이터 협업 모집"
      title={data.title}
      status={{ label: open ? `모집 중 · ${dday(data.recruit_until)}` : "모집 종료", open }}
      poster={{
        name: who.name ?? "크리에이터",
        href: who.ref ? `/creators/${who.ref}` : null,
        sub: who.example ? "예시 프로필" : "크리에이터",
        badges: (
          <>
            {who.verified && <span className="posting-badge verified">인증</span>}
            {who.hot && <span className="posting-badge hot">HOT</span>}
          </>
        ),
      }}
      chips={[...data.categories, data.format]}
      facts={[
        { label: "모집 마감", value: data.recruit_until.replaceAll("-", ". ") },
        { label: "모집 인원", value: details.success && details.data.headcount ? `${details.data.headcount}명` : "협의" },
        { label: "콘텐츠 형식", value: data.format },
        { label: "분야", value: data.categories.join(" · ") },
      ]}
      action={
        owned ? (
          <CollabOwnerControls
            id={data.id}
            title={data.title}
            description={data.description}
            format={data.format}
            categories={data.categories}
            recruitUntil={data.recruit_until}
            status={data.status}
            details={details.success ? details.data : {}}
          />
        ) : open ? (
          <StartChatButton context="collab" target={data.id} signedIn={Boolean(user)} />
        ) : (
          <p>모집이 종료된 협업입니다</p>
        )
      }
      note={owned ? undefined : "채팅 문의로 채널 링크와 아이디어를 보내 지원할 수 있어요. 연락처는 대화에서 서로 합의한 뒤 나누세요"}
    >
      <PostingSections
        lead={[{ title: "협업 소개", body: data.description }]}
        details={details.success ? { ...details.data, intro: details.data.intro } : null}
      />
    </PostingLayout>
  );
}
