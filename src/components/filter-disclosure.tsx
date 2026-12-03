"use client";

import { useEffect, useRef } from "react";

/** Filter panel: always open on desktop, collapsible on narrow screens (starts closed there). */
export function FilterDisclosure({
  summary,
  children,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 741px)");
    const sync = () => {
      if (ref.current) ref.current.open = query.matches;
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return (
    <details ref={ref} className="cd-filters-details" open>
      <summary>{summary}</summary>
      {children}
    </details>
  );
}
