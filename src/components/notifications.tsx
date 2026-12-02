"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { browserCookieOptions } from "@/lib/browser-auth-cookie";
import { Bell } from "lucide-react";
const REFRESH = "adme:notifications";
const POLL_MS = 30_000;
// Realtime is only a "something changed" signal; the count always comes from the server (RLS-checked).
export function NotificationBadge({
  userId,
  initial,
}: {
  userId: string;
  initial: number;
}) {
  const [unread, setUnread] = useState(initial);
  const [realtimeState, setRealtimeState] = useState("connecting");
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const value = (await res.json()).unread;
        if (Number.isSafeInteger(value) && value >= 0) setUnread(value);
      }
    } catch {
      /* keep the last known count; the next poll retries */
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => {
      if (!stopped) void refresh();
    });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const db = url && key ? createBrowserClient(url, key, { cookieOptions: browserCookieOptions() }) : null;
    let channel: ReturnType<NonNullable<typeof db>["channel"]> | null = null;
    let stopped = false;
    let subscriptionTimeout: number | undefined;
    // Attach the user's token before subscribing; otherwise RLS treats the socket as anon and drops events.
    // If storage/session restore fails, keep the server-checked poll as a visible fallback.
    if (!db)
      queueMicrotask(() => {
        if (!stopped) setRealtimeState("polling");
      });
    else {
      subscriptionTimeout = window.setTimeout(() => {
        if (!stopped) setRealtimeState("polling");
      }, 5_000);
      void (async () => {
        try {
          const { data, error } = await db.auth.getSession();
          if (stopped) return;
          if (error || !data.session) {
            setRealtimeState("polling");
            return;
          }
          await db.realtime.setAuth(data.session.access_token);
          if (stopped) return;
          channel = db
            .channel(`notifications-${userId}`)
            .on(
              "postgres_changes",
              {
                event: "INSERT",
                schema: "public",
                table: "notifications",
                filter: `user_id=eq.${userId}`,
              },
              refresh,
            )
            .on(
              "postgres_changes",
              {
                event: "*",
                schema: "public",
                table: "notification_cursors",
                filter: `user_id=eq.${userId}`,
              },
              refresh,
            )
            .subscribe((status) => {
              if (stopped) return;
              if (subscriptionTimeout) window.clearTimeout(subscriptionTimeout);
              setRealtimeState(
                status === "SUBSCRIBED"
                  ? "subscribed"
                  : status === "CHANNEL_ERROR" ||
                      status === "TIMED_OUT" ||
                      status === "CLOSED"
                    ? "polling"
                    : "connecting",
              );
            });
        } catch {
          if (!stopped) setRealtimeState("polling");
          if (subscriptionTimeout) window.clearTimeout(subscriptionTimeout);
        }
      })();
    }
    const timer = setInterval(refresh, POLL_MS); // fallback when realtime is unavailable
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(REFRESH, refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(REFRESH, refresh);
      stopped = true;
      if (subscriptionTimeout) window.clearTimeout(subscriptionTimeout);
      if (channel) db?.removeChannel(channel);
    };
  }, [userId, refresh]);
  return (
    <Link
      href="/notifications"
      className="nav-notification"
      aria-label={unread ? `알림, ${unread}개 안 읽음` : "알림, 새 알림 없음"}
    >
      <Bell size={21} aria-hidden="true" />
      {unread > 0 && (
        <span className="nav-notification-count" aria-hidden="true">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
      <span
        className="sr-only"
        data-testid="unread-count"
        data-realtime-state={realtimeState}
        aria-live="polite"
      >
        {unread > 0
          ? `${unread > 99 ? "99+" : unread}개 안 읽음`
          : "새 알림 없음"}
      </span>
    </Link>
  );
}
export function MarkAllRead({ upto }: { upto: number }) {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        className="button outline"
        disabled={upto === 0}
        onClick={async () => {
          const res = await fetch("/api/read", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ upto }),
          }).catch(() => null);
          if (!res?.ok) return setError("읽음 처리에 실패했습니다");
          window.dispatchEvent(new Event(REFRESH));
          router.refresh();
        }}
      >
        모두 읽음으로 표시
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}
