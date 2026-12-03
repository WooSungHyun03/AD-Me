import Link from "next/link";
import { detailSections, type PostingDetails, type PostingSection } from "@/lib/posting-details";
import "../app/posting.css";

export type PostingFact = { label: string; value: React.ReactNode };

// Sections of a posting (check-list items or prose), in reading order.
export function PostingSections({ details, lead }: { details?: PostingDetails | null; lead?: PostingSection[] }) {
  const sections = [...(lead ?? []), ...detailSections(details)];
  return (
    <div className="posting-sections">
      {sections.map((section) => (
        <section key={section.title} className="posting-section">
          <h2>{section.title}</h2>
          {section.body && <p>{section.body}</p>}
          {section.items && <ul>{section.items.map((row) => <li key={row}>{row}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}

// Job-listing frame: poster header, detail sections and a sticky summary with the call to action.
export function PostingLayout({
  backHref,
  backLabel,
  eyebrow,
  title,
  status,
  poster,
  chips = [],
  facts,
  children,
  action,
  note,
  cover,
}: {
  cover?: React.ReactNode;
  backHref: string;
  backLabel: string;
  eyebrow: string;
  title: string;
  status: { label: string; open: boolean };
  poster?: { name: string; href?: string | null; sub?: string; badges?: React.ReactNode; mark?: React.ReactNode };
  chips?: string[];
  facts: PostingFact[];
  children: React.ReactNode;
  action: React.ReactNode;
  note?: string;
}) {
  return (
    <section className="figma-width posting-page">
      <Link className="posting-back" href={backHref}>← {backLabel}</Link>
      <header className="posting-head">
        {cover && <div className="posting-cover">{cover}</div>}
        <div className="posting-head-top">
          <span className={`posting-status ${status.open ? "open" : "closed"}`}>{status.label}</span>
          <span className="figma-eyebrow">{eyebrow}</span>
        </div>
        <h1>{title}</h1>
        {poster && (        <div className="posting-poster">
          {poster.mark ?? <span className="posting-avatar" aria-hidden="true">{Array.from(poster.name)[0]}</span>}
          <div>
            <strong>{poster.href ? <Link href={poster.href}>{poster.name}</Link> : poster.name}</strong>
            {poster.sub && <small>{poster.sub}</small>}
          </div>
          {poster.badges}
        </div>
        )}
        {chips.length > 0 && <ul className="posting-chips">{chips.map((chip) => <li key={chip}>{chip}</li>)}</ul>}
      </header>
      <div className="posting-grid">
        <div className="posting-body">{children}</div>
        <aside className="posting-summary" aria-label="모집 요약">
          <h2>모집 요약</h2>
          <dl>
            {facts.map((fact) => (
              <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>
            ))}
          </dl>
          <div className="posting-action">{action}</div>
          {note && <p className="posting-note">{note}</p>}
        </aside>
      </div>
    </section>
  );
}
