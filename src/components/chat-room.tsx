"use client";
import { useCallback, useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
type Message = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
};
export function ChatRoom({
  threadId,
  initial,
  userId,
}: {
  threadId: string;
  initial: Message[];
  userId: string;
}) {
  const [items, setItems] = useState(initial),
    [body, setBody] = useState(""),
    [sending, setSending] = useState(false),
    [error, setError] = useState("");
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/direct-threads/${threadId}`, {
      cache: "no-store",
    });
    if (r.ok) {
      const data = await r.json();
      setItems(data.items ?? []);
    }
  }, [threadId]);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    const db = createBrowserClient(url, key);
    const channel = db
      .channel(`direct-${threadId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "adme_messaging",
          table: "direct_messages",
          filter: `thread_id=eq.${threadId}`,
        },
        () => void refresh(),
      )
      .subscribe();
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => {
      window.clearInterval(timer);
      void db.removeChannel(channel);
    };
  }, [refresh, threadId]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/direct-threads/${threadId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: body.trim() }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw Error(data.error?.message ?? "메시지를 보내지 못했습니다");
      }
      setBody("");
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "메시지를 보내지 못했습니다",
      );
    } finally {
      setSending(false);
    }
  }
  return (
    <section className="chat-room">
      <ol className="chat-messages" aria-live="polite">
        {items.map((m) => (
          <li key={m.id} className={m.senderId === userId ? "mine" : "theirs"}>
            <p>{m.body}</p>
            <time>
              {new Date(m.createdAt).toLocaleString("ko-KR", {
                timeZone: "Asia/Seoul",
              })}
            </time>
          </li>
        ))}
      </ol>
      <form className="chat-composer" onSubmit={send}>
        <label className="sr-only" htmlFor="chat-body">
          메시지
        </label>
        <textarea
          id="chat-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={3000}
          required
          placeholder="메시지를 입력해주세요"
        />
        <button className="button primary" disabled={sending || !body.trim()}>
          보내기
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  );
}
