import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, configured, supabase } from "@/lib/supabase";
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
  return (
    <section className="figma-width collab-page chat-list">
      <p className="figma-eyebrow">MESSAGES</p>
      <h1>채팅</h1>
      {threads.length ? (
        threads.map((t) => (
          <Link
            className="result chat-list-item"
            key={t.id}
            href={`/chats/${t.id}`}
          >
            <span>
              {t.unread && (
                <i className="chat-unread-dot" aria-label="읽지 않은 메시지" />
              )}
              <strong>{t.otherName}</strong> · {t.title}
              <p>{t.lastMessage ?? "대화가 시작되었습니다"}</p>
              <small>{new Date(t.lastMessageAt).toLocaleString("ko-KR")}</small>
            </span>
          </Link>
        ))
      ) : (
        <p>아직 시작한 대화가 없습니다</p>
      )}
    </section>
  );
}
