import Link from "next/link";
import type { ReactNode } from "react";

export type StateAction = { href: string; label: string; primary?: boolean };

/** Empty / not-found / error panel: always states what happened and offers a way forward. */
export function StatePanel({
  eyebrow,
  title,
  description,
  actions = [],
  children,
  role,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: StateAction[];
  children?: ReactNode;
  role?: "alert" | "status";
}) {
  return (
    <section className="wrap ui-state" role={role}>
      {eyebrow && <p className="ui-state-eyebrow">{eyebrow}</p>}
      <h1 className="ui-state-title">{title}</h1>
      {description && <p className="ui-state-desc">{description}</p>}
      <div className="ui-state-actions">
        {children}
        {actions.map((a) => (
          <Link
            key={a.href + a.label}
            className={a.primary ? "button primary" : "button outline"}
            href={a.href}
          >
            {a.label}
          </Link>
        ))}
      </div>
    </section>
  );
}

export function Skeleton({
  w,
  h = 16,
  className = "",
}: {
  w?: number | string;
  h?: number | string;
  className?: string;
}) {
  return (
    <span
      className={`ui-skeleton ${className}`}
      style={{ width: w, height: h }}
      aria-hidden="true"
    />
  );
}

/** Route-level loading placeholder. `kind` mirrors the final layout so nothing jumps on load. */
export function PageSkeleton({
  kind = "detail",
  label = "불러오는 중",
}: {
  kind?: "detail" | "form" | "list" | "table";
  label?: string;
}) {
  return (
    <section className="wrap ui-skel-page" aria-busy="true">
      <p className="sr-only" role="status">
        {label}…
      </p>
      <Skeleton w={96} h={14} />
      <Skeleton w="min(480px, 70%)" h={36} className="ui-skel-title" />
      {kind === "detail" && (
        <div className="ui-skel-detail">
          <div className="ui-skel-main">
            <Skeleton h={140} />
            <div className="ui-skel-stats">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} h={72} />
              ))}
            </div>
            <Skeleton h={14} />
            <Skeleton w="85%" h={14} />
            <Skeleton w="70%" h={14} />
          </div>
          <div className="ui-skel-side">
            <Skeleton h={220} />
          </div>
        </div>
      )}
      {kind === "form" && (
        <div className="ui-skel-form">
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <Skeleton w={96} h={14} />
              <Skeleton h={44} />
            </div>
          ))}
          <Skeleton w={160} h={44} />
        </div>
      )}
      {kind === "list" && (
        <div className="ui-skel-list">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} h={72} />
          ))}
        </div>
      )}
      {kind === "table" && (
        <div className="ui-skel-list">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} h={44} />
          ))}
        </div>
      )}
    </section>
  );
}
