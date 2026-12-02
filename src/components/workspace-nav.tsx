"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChatUnreadBadge } from "@/components/chat-unread-badge";

export type WorkspaceNavItem = {
  href: string;
  label: string;
  kind?: "chat";
  /** Match only this exact path (the overview); others match by prefix. */
  exact?: boolean;
};

export function WorkspaceNav({
  primary,
  tools,
}: {
  primary: WorkspaceNavItem[];
  tools: WorkspaceNavItem[];
}) {
  const path = usePathname();
  const active = (item: WorkspaceNavItem) =>
    item.exact
      ? path === item.href
      : path === item.href || path.startsWith(item.href + "/");
  return (
    <nav className="ws-nav" aria-label="워크스페이스 메뉴">
      <ul className="ws-nav-main">
        {primary.map((item) => (
          <li key={item.href}>
            {item.kind === "chat" ? (
              <ChatUnreadBadge
                className={active(item) ? "ws-link is-active" : "ws-link"}
              />
            ) : (
              <Link
                href={item.href}
                className={active(item) ? "ws-link is-active" : "ws-link"}
                aria-current={active(item) ? "page" : undefined}
              >
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {tools.length > 0 && (
        <div className="ws-tools">
          <p className="ws-group-label" id="ws-tools-label">도구</p>
          <ul aria-labelledby="ws-tools-label">
            {tools.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={active(item) ? "ws-link is-active" : "ws-link"}
                  aria-current={active(item) ? "page" : undefined}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </nav>
  );
}
