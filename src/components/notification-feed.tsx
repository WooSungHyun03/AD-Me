import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { loadNotifications, notificationText } from "@/lib/notifications";
import { MarkAllRead } from "@/components/notifications";

/** The notification inbox, shown as a feed at the bottom of the workspace overview (there is no separate inbox page). */
export async function NotificationFeed({ db }: { db: Awaited<ReturnType<typeof supabase>> }) {
  const { items, lastReadId } = await loadNotifications(db, 50);
  return (
    <section className="ws-section ws-feed" id="notifications" aria-labelledby="ws-notifications">
      <header>
        <h2 id="ws-notifications">알림 {items.some((n) => n.id > lastReadId) && <span className="badge status-success">새 알림</span>}</h2>
        <MarkAllRead upto={items[0]?.id ?? 0} />
      </header>
      {items.length === 0 ? (
        <p className="ws-notice">아직 받은 알림이 없습니다</p>
      ) : (
        <ul className="ws-feed-list">
          {items.map((n) => (
            <li key={n.id} data-testid="notification" data-unread={n.id > lastReadId}>
              <Link href={n.proposal_id ? `/dashboard/proposals#proposal-${n.proposal_id}` : n.campaign_id ? `/campaigns/${n.campaign_id}` : "/saved-searches"}>
                {n.id > lastReadId && <span className="ws-feed-dot" aria-label="새 알림" />}
                <span>{notificationText(n)}</span>
                <time dateTime={n.created_at}>{new Date(n.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
