import { notFound } from "next/navigation";
import { configured, supabase, currentUser } from "@/lib/supabase";
import { InterestButton } from "@/components/interest-button";
import { StartChatButton } from "@/components/start-chat-button";
import { CollabOwnerControls } from "@/components/collab-owner-controls";
import { PostingLayout, PostingSections } from "@/components/posting-layout";
import { detailLabels, postingDetailsSchema, type PostingSection } from "@/lib/posting-details";
import { YoutubeImage } from "@/components/youtube-image";
import { VerifiedMark } from "@/components/collab-author";
import { loadCollabAuthors, pickCollabAuthor } from "@/lib/collab-authors";
import { youtubeCount } from "@/lib/featured-youtube";

const dday = (date: string) => {
  const days = Math.ceil((Date.parse(date + "T23:59:59+09:00") - Date.now()) / 86400000);
  return days < 0 ? "마감" : days === 0 ? "오늘 마감" : `D-${days}`;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!configured()) return {};
  const { data } = await (await supabase())
    .from("creator_collabs")
    .select("title,description")
    .eq("id", id)
    .maybeSingle();
  if (!data) return {};
  return {
    title: data.title,
    description: data.description.slice(0, 150),
    alternates: { canonical: `/collabs/${id}` },
  };
}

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
  const [{ data: owned }, { data: poster }, authors] = await Promise.all([
    user ? db.rpc("creator_collab_owned", { p_id: id }) : Promise.resolve({ data: false }),
    db.rpc("creator_collab_poster", { p_id: id }),
    loadCollabAuthors(),
  ]);
  const details = postingDetailsSchema.safeParse(data.details ?? {});
  const d = details.success ? details.data : null;
  const open = data.status === "open" && dday(data.recruit_until) !== "마감";
  // Posts are presented under a verified real channel (see lib/collab-authors).
  const author = pickCollabAuthor(data, authors);
  const who = (poster ?? {}) as { name?: string; ref?: string | null; verified?: boolean };
  // Sections the poster did not write are derived from the post's own fields.
  const lead: PostingSection[] = [{ title: "협업 소개", body: data.description }];
  if (!d?.requirements?.length)
    lead.push({
      title: "모집 대상",
      items: [`${data.categories.join(" · ")} 분야 크리에이터`, `${data.format} 콘텐츠를 함께 만들 수 있는 채널`],
    });
  if (!d?.process?.length)
    lead.push({
      title: "협업 방식",
      body: `${data.format} 형식으로 함께 기획하고 제작해요. 세부 역할과 일정은 채팅으로 조율합니다.`,
    });
  if (!d?.schedule)
    lead.push({
      title: detailLabels.schedule,
      items: [`모집 마감 ${data.recruit_until.replaceAll("-", ". ")}`, "제작·공개 일정은 선정 후 협의"],
    });
  return (
    <PostingLayout
      backHref="/collabs"
      backLabel="크리에이터 협업"
      eyebrow="크리에이터 협업 모집"
      title={data.title}
      status={{ label: open ? `모집 중 · ${dday(data.recruit_until)}` : "모집 종료", open }}
      poster={
        author
          ? {
              name: author.title,
              href: `/creators/youtube/${author.channel_id}`,
              sub: `YouTube 구독자 ${youtubeCount(author.subscriber_count)}`,
              mark: <YoutubeImage src={author.metadata?.avatar} kind="avatar" />,
              badges: <VerifiedMark />,
            }
          : {
              name: who.name ?? "크리에이터",
              href: who.ref ? `/creators/${who.ref}` : null,
              sub: "크리에이터",
              badges: who.verified ? <span className="posting-badge verified">인증</span> : undefined,
            }
      }
      chips={[...data.categories, data.format]}
      facts={[
        { label: "모집 마감", value: data.recruit_until.replaceAll("-", ". ") },
        { label: "모집 인원", value: d?.headcount ? `${d.headcount}명` : "협의" },
        { label: "콘텐츠 형식", value: data.format },
        { label: "분야", value: data.categories.join(" · ") },
        ...(author ? [{ label: "게시 채널", value: `${author.title} · ${youtubeCount(author.subscriber_count)}` }] : []),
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
            details={d ?? {}}
          />
        ) : open ? (
          <>
            <StartChatButton context="collab" target={data.id} signedIn={Boolean(user)} />
            {user && <InterestButton kind="collab" id={data.id} label={data.title.slice(0, 120)} />}
          </>
        ) : (
          <p>모집이 종료된 협업입니다</p>
        )
      }
      note={owned || d?.apply ? undefined : "채팅 문의로 채널 링크와 아이디어를 보내 지원할 수 있어요. 연락처는 대화에서 서로 합의한 뒤 나누세요"}
    >
      <PostingSections lead={lead} details={d} />
    </PostingLayout>
  );
}
