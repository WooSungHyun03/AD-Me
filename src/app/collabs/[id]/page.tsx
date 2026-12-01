import Link from "next/link";
import { notFound } from "next/navigation";
import { configured, supabase, currentUser } from "@/lib/supabase";
import { StartChatButton } from "@/components/start-chat-button";
import { CollabOwnerControls } from "@/components/collab-owner-controls";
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
      .select("id,title,description,categories,format,recruit_until,status")
      .eq("id", id)
      .maybeSingle();
  if (!data) notFound();
  const user = await currentUser();
  const { data: owned } = user
    ? await db.rpc("creator_collab_owned", { p_id: id })
    : { data: false };
  return (
    <section className="figma-width collab-page">
      <Link href="/collabs">← 크리에이터 협업</Link>
      <article>
        <p className="figma-eyebrow">크리에이터 협업</p>
        <h1>{data.title}</h1>
        <p>{data.description}</p>
        <p>
          {data.categories.join(" · ")} · {data.format}
        </p>
        <p>
          모집 마감 {data.recruit_until} ·{" "}
          {data.status === "open" ? "모집 중" : "모집 종료"}
        </p>
        {owned && (
          <CollabOwnerControls
            id={data.id}
            title={data.title}
            description={data.description}
            format={data.format}
            categories={data.categories}
            recruitUntil={data.recruit_until}
            status={data.status}
          />
        )}
        {data.status === "open" && !owned && (
          <StartChatButton
            context="collab"
            target={data.id}
            signedIn={Boolean(user)}
          />
        )}
      </article>
    </section>
  );
}
