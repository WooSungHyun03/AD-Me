"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
export function ChatUnreadBadge({ className }: { className?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let live = true;
    async function load() {
      const r = await fetch("/api/direct-threads", { cache: "no-store" }).catch(
        () => null,
      );
      if (r?.ok) {
        const data = await r.json();
        if (live && Array.isArray(data))
          setCount(data.filter((x: { unread?: boolean }) => x.unread).length);
      }
    }
    void load();
    const id = window.setInterval(() => void load(), 30000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);
  return (
    <Link href="/chats" className={className}>
      채팅
      {count > 0 && (
        <span
          className="chat-nav-count"
          aria-label={`읽지 않은 대화 ${count}개`}
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
