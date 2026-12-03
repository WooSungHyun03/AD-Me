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
  /** Extra path prefixes that keep this item highlighted (e.g. merged pages). */
  also?: string[];
  /** Path prefixes that must not highlight this item. */
  not?: string[];
};
export type WorkspaceNavGroup = { label?: string; items: WorkspaceNavItem[] };

const under = (path: string, base: string) =>
  path === base || path.startsWith(base + "/");

export function isNavActive(item: WorkspaceNavItem, path: string) {
  const base = item.href.split("?")[0];
  if (item.not?.some((n) => under(path, n))) return false;
  if (item.also?.some((a) => under(path, a))) return true;
  return item.exact ? path === base : under(path, base);
}

export function WorkspaceNav({ groups }: { groups: WorkspaceNavGroup[] }) {
  const path = usePathname();
  return (
    <nav className="ws-nav" aria-label="워크스페이스 메뉴">
      {groups.map((g, i) => (
        <div className="ws-group" key={g.label ?? i}>
          {g.label && <p className="ws-group-label">{g.label}</p>}
          <ul>
            {g.items.map((item) => {
              const on = isNavActive(item, path);
              const cls = on ? "ws-link is-active" : "ws-link";
              return (
                <li key={item.href}>
                  {item.kind === "chat" ? (
                    <ChatUnreadBadge className={cls} />
                  ) : (
                    <Link
                      href={item.href}
                      className={cls}
                      aria-current={on ? "page" : undefined}
                    >
                      {item.label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
