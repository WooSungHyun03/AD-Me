import { brandizeDeep } from "@/lib/brand-identity";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, configured, supabase } from "@/lib/supabase";
import { listTime } from "@/lib/chat-format";
import "../chat.css";
export const metadata = { title: "채팅" };
type Thread = {
  id: string;
  title: string;
  otherName: string;
  identity?: { role?: string } | null;
  lastMessage: string | null;
  lastMessageAt: string;
  unread: boolean;
  unreadCount?: number;
  pinned?: boolean;
};
export default async function Chats() {
  const user = await currentUser();
  if (!user) redirect("/login");
  let threads: Thread[] = [];
  if (configured()) {
    const { data } = await (await supabase()).rpc("direct_thread_list");
    if (Array.isArray(data)) threads = brandizeDeep(data as Thread[]);
  }
  return (
    <section className="figma-width kk-shell list">
      <aside className="kk-side">
        <header className="kk-side-head"><h1>채팅</h1><small>{threads.length ? `${threads.length}개의 대화` : ""}</small></header>
        <nav aria-label="대화 목록">
          {threads.length ? (
            <ul className="kk-list">
              {threads.map((t) => (
                <li key={t.id}>
                  <Link className="kk-item chat-list-item" href={`/chats/${t.id}`}>
                    <span className="kk-avatar" aria-hidden="true">{Array.from(t.otherName)[0]}</span>
                    <span className="kk-copy">
                      <strong>{t.pinned && <i className="kk-pinned" aria-label="고정됨">📌</i>}{t.otherName}{t.identity?.role && <small>{t.identity.role}</small>}</strong>
                      <span>{t.lastMessage ?? "대화가 시작되었습니다"}</span>
                      <em>{t.title}</em>
                    </span>
                    <span className="kk-meta">
                      <time>{listTime(t.lastMessageAt)}</time>
                      {t.unread && <i className="kk-badge" aria-label={`읽지 않은 메시지 ${t.unreadCount ?? 1}개`}>{(t.unreadCount ?? 1) > 99 ? "99+" : (t.unreadCount ?? 1)}</i>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="kk-empty">아직 시작한 대화가 없습니다<br />캠페인이나 협업 글에서 채팅 문의를 눌러보세요</p>
          )}
        </nav>
      </aside>
      <div className="kk-placeholder"><p>대화를 선택하면 메시지가 여기에 표시됩니다</p></div>
    </section>
  );
}
