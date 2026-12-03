import Link from "next/link";
import type { ReactNode } from "react";

export type Crumb = { label: string; href?: string };

/** Consistent page header: optional breadcrumb, title, one-line description and primary actions. */
export function PageHeader({
  title,
  description,
  crumbs,
  actions,
}: {
  title: string;
  description?: string;
  crumbs?: Crumb[];
  actions?: ReactNode;
}) {
  return (
    <header className="ws-head">
      <div>
        {crumbs && crumbs.length > 0 && (
          <nav className="ws-crumbs" aria-label="현재 위치">
            <ol>
              {crumbs.map((c, i) => (
                <li key={c.label}>
                  {c.href && i < crumbs.length - 1 ? (
                    <Link href={c.href}>{c.label}</Link>
                  ) : (
                    <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>
                      {c.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="ws-head-actions">{actions}</div>}
    </header>
  );
}

export type Tone = "neutral" | "info" | "success" | "warn" | "danger";
export function Chip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`ws-chip tone-${tone}`}>{children}</span>;
}

export const PROPOSAL_TONE: Record<string, Tone> = {
  pending: "warn",
  accepted: "info",
  submitted: "warn",
  revision_requested: "warn",
  completed: "success",
  rejected: "neutral",
  cancelled: "neutral",
};
export const CAMPAIGN_TONE: Record<string, Tone> = {
  draft: "neutral",
  published: "success",
  closed: "neutral",
};

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="ws-empty">
      <p>
        <strong>{title}</strong>
      </p>
      {hint && <p className="ws-empty-hint">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ children }: { children: ReactNode }) {
  return (
    <p className="ws-error" role="alert">
      {children}
    </p>
  );
}

/** Flat row of figures; a figure with a link is clickable and a zero is visually muted. */
export function Kpis({
  items,
  label,
}: {
  label: string;
  items: { label: string; value: ReactNode; href?: string; hint?: string }[];
}) {
  return (
    <dl className="ws-kpis" aria-label={label}>
      {items.map((k) => (
        <div key={k.label} className={k.value === 0 ? "is-zero" : undefined}>
          <dt>{k.label}</dt>
          <dd>{k.href ? <Link href={k.href}>{k.value}</Link> : k.value}</dd>
          {k.hint && <small>{k.hint}</small>}
        </div>
      ))}
    </dl>
  );
}

/** Tabs rendered as links so they work without client JS and keep the URL shareable. */
export function Tabs({
  label,
  items,
  testId,
}: {
  label: string;
  testId?: string;
  items: {
    href: string;
    label: string;
    count?: number;
    active: boolean;
    data?: string;
  }[];
}) {
  return (
    <nav className="ws-tabs" aria-label={label} data-testid={testId}>
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={t.active ? "ws-tab is-active" : "ws-tab"}
          aria-current={t.active ? "page" : undefined}
          data-stage={t.data}
        >
          {t.label}{" "}
          {t.count !== undefined && <strong>{t.count}</strong>}
        </Link>
      ))}
    </nav>
  );
}

/** GET form that filters a server-rendered list; no client state. */
export function FilterBar({
  q,
  placeholder,
  hidden,
  sort,
  children,
}: {
  q: string;
  placeholder: string;
  hidden?: Record<string, string | undefined>;
  sort?: { value: string; options: [string, string][] };
  children?: ReactNode;
}) {
  return (
    <form className="ws-filter" role="search" method="get">
      {Object.entries(hidden ?? {}).map(([k, v]) =>
        v ? <input key={k} type="hidden" name={k} value={v} /> : null,
      )}
      <input
        type="search"
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={80}
      />
      {sort && (
        <select name="sort" defaultValue={sort.value} aria-label="정렬">
          {sort.options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      )}
      {children}
      <button className="button outline small" type="submit">
        검색
      </button>
    </form>
  );
}

/** Skeleton shown by route-level loading.tsx inside the workspace shell. */
export function WorkspaceSkeleton() {
  return (
    <div className="ws-skeleton" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">불러오는 중입니다</span>
      <i className="sk sk-title" />
      <i className="sk sk-line" />
      <div className="sk-grid">
        <i className="sk sk-block" />
        <i className="sk sk-block" />
        <i className="sk sk-block" />
      </div>
      <i className="sk sk-row" />
      <i className="sk sk-row" />
      <i className="sk sk-row" />
    </div>
  );
}

export const krDate = (v: string) =>
  new Date(v).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
