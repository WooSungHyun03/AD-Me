import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, configured, supabase } from "@/lib/supabase";
import { ChatRoom } from "@/components/chat-room";
export default async function ChatRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params,
    user = await currentUser();
  if (!user) redirect("/login");
  if (!configured()) notFound();
  const { data, error } = await (
    await supabase()
  ).rpc("direct_thread_page", { p_thread: id });
  if (error || !data) notFound();
  return (
    <section className="figma-width collab-page chat-page">
      <Link href="/chats">← 채팅 목록</Link>
      <h1>
        {data.thread.otherName} · {data.thread.title}
      </h1>
      <ChatRoom threadId={id} initial={data.items} userId={user.id} />
    </section>
  );
}
