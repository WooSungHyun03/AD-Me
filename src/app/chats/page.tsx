import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, configured, supabase } from "@/lib/supabase";
import "../features.css";
export const metadata = { title: "채팅" };
type Thread = {
  id: string;
  title: string;
  otherName: string;
  lastMessage: string | null;
  lastMessageAt: string;
  unread: boolean;
};
export default async function Chats() {
  const user = await currentUser();
  if (!user) redirect("/login");
  let threads: Thread[] = [];
  if (configured()) {
    const { data } = await (await supabase()).rpc("direct_thread_list");
    if (Array.isArray(data)) threads = data as Thread[];
  }
  return <section className="figma-width collab-page chat-shell chat-shell-list">
    <aside className="chat-sidebar"><header><p className="figma-eyebrow">MESSAGES</p><h1>채팅</h1></header>
      <nav aria-label="대화 목록">{threads.length ? threads.map((t) => <Link className="chat-list-item" key={t.id} href={`/chats/${t.id}`}>
        <span className="chat-avatar" aria-hidden="true">{t.otherName.slice(0,1)}</span><span className="chat-list-copy"><strong>{t.otherName}</strong><small>{t.title}</small><p>{t.lastMessage ?? "대화가 시작되었습니다"}</p></span>
        <span className="chat-list-meta">{t.unread && <i className="chat-unread-dot" aria-label="읽지 않은 메시지" />}<time>{new Intl.DateTimeFormat("ko-KR",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Seoul"}).format(new Date(t.lastMessageAt))}</time></span>
      </Link>) : <p className="chat-empty">아직 시작한 대화가 없습니다</p>}</nav>
    </aside><div className="chat-placeholder"><p>대화를 선택하면 메시지가 여기에 표시됩니다</p></div>
  </section>;
}
