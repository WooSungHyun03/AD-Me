import { brandizeDeep, brandizeText } from "@/lib/brand-identity";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, configured, supabase } from "@/lib/supabase";
import { ChatRoom } from "@/components/chat-room";
import { listTime } from "@/lib/chat-format";
import "../../chat.css";
export const metadata = { title: "채팅", robots: { index: false } };
export default async function ChatRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params,
    user = await currentUser();
  if (!user) redirect("/login");
  if (!configured()) notFound();
  const db = await supabase();
  const { data, error } = await db.rpc("direct_thread_page", { p_thread: id });
  if (error || !data) notFound();
  const messageIds = data.items?.map((item: {id:string}) => item.id) ?? [];
  const fileResult = messageIds.length ? await db.from("conversation_files").select("id,message_id,original_name,mime,size_bytes").in("message_id", messageIds) : { data: [] };
  const initial = (data.items ?? []).map((item: {id:string}) => ({ ...item, attachments: (fileResult.data ?? []).filter((f: {message_id:string}) => f.message_id === item.id).map((f: {id:string;original_name:string;mime:string;size_bytes:number}) => ({ id:f.id,name:f.original_name,mime:f.mime,size:f.size_bytes,url:`/api/direct-threads/${id}/files/${f.id}` })) }));
  const list = brandizeDeep((await (await supabase()).rpc("direct_thread_list")).data) as { id: string; otherName: string; title: string; identity?: { role?: string } | null; lastMessage: string | null; lastMessageAt: string; unread: boolean; unreadCount?: number; pinned?: boolean }[] | null;
  const other = brandizeText(String(data.thread.otherName));
  return (
    <section className="figma-width kk-shell room">
      <aside className="kk-side">
        <header className="kk-side-head"><h1>채팅</h1></header>
        <ul className="kk-list">
          {list?.map((t) => (
            <li key={t.id}>
              <Link className="kk-item chat-list-item" aria-current={t.id === id ? "page" : undefined} href={`/chats/${t.id}`}>
                <span className="kk-avatar" aria-hidden="true">{Array.from(t.otherName)[0]}</span>
                <span className="kk-copy"><strong>{t.pinned && <i className="kk-pinned" aria-label="고정됨">📌</i>}{t.otherName}</strong><span>{t.lastMessage ?? "대화가 시작되었습니다"}</span><em>{t.title}</em></span>
                <span className="kk-meta"><time>{listTime(t.lastMessageAt)}</time>{t.unread && t.id !== id && <i className="kk-badge" aria-label={`읽지 않은 메시지 ${t.unreadCount ?? 1}개`}>{(t.unreadCount ?? 1) > 99 ? "99+" : (t.unreadCount ?? 1)}</i>}</span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>
      <div className="kk-main">
        <ChatRoom
          threadId={id}
          initial={initial}
          userId={user.id}
          otherReadAt={data.thread.otherReadAt}
          initialBlocked={data.thread.blocked}
          initialPinned={Boolean(data.thread.pinned)}
          otherName={other}
          otherRole={data.thread.identity?.role ?? ""}
          contextTitle={brandizeText(String(data.thread.title))}
          links={[
            data.thread.identity?.profileUrl ? { href: data.thread.identity.profileUrl, label: "프로필" } : null,
            data.thread.context === "campaign" ? { href: `/jobs/${data.thread.contextId}`, label: "캠페인" } : null,
            data.thread.context === "collab" ? { href: `/collabs/${data.thread.contextId}`, label: "모집 글" } : null,
          ].filter((x): x is { href: string; label: string } => Boolean(x))}
        />
      </div>
    </section>
  );
}
