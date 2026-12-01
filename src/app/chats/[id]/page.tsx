import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, configured, supabase } from "@/lib/supabase";
import { ChatRoom } from "@/components/chat-room";
import "../../features.css";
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
  return (
    <section className="figma-width collab-page chat-shell chat-shell-room">
      <aside className="chat-sidebar"><Link className="chat-back" href="/chats">← 대화 목록</Link><p className="figma-eyebrow">MESSAGES</p><h1>채팅</h1>
      {(await (await supabase()).rpc("direct_thread_list")).data?.map((t: {id:string;otherName:string;title:string;lastMessage:string|null;lastMessageAt:string;unread:boolean}) => <Link className={`chat-list-item ${t.id===id?"selected":""}`} key={t.id} href={`/chats/${t.id}`}><span className="chat-avatar">{t.otherName.slice(0,1)}</span><span className="chat-list-copy"><strong>{t.otherName}</strong><small>{t.title}</small><p>{t.lastMessage??"대화가 시작되었습니다"}</p></span>{t.unread&&<i className="chat-unread-dot" aria-label="읽지 않은 메시지"/>}</Link>)}</aside>
      <div className="chat-main"><header className="chat-header"><div className="chat-avatar chat-avatar-large">{String(data.thread.otherName).slice(0,1)}</div><div><h1>{data.thread.otherName}</h1><p>{data.thread.identity?.role} · {data.thread.title}</p></div><div className="chat-header-links">{data.thread.identity?.profileUrl&&<Link href={data.thread.identity.profileUrl}>프로필</Link>}{data.thread.context==="campaign"&&<Link href={`/jobs/${data.thread.contextId}`}>캠페인</Link>}{data.thread.context==="collab"&&<Link href={`/collabs/${data.thread.contextId}`}>모집 글</Link>}</div></header>
      <ChatRoom threadId={id} initial={initial} userId={user.id} otherReadAt={data.thread.otherReadAt} initialBlocked={data.thread.blocked} />
      </div>
    </section>
  );
}
