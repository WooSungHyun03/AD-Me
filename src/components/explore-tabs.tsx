import Link from "next/link";
export function ExploreTabs({
  active,
}: {
  active: "creators" | "campaigns" | "collabs" | "brands";
}) {
  return (
    <nav className="explore-tabs" aria-label="탐색 대상">
      {[
        { id: "creators", href: "/creators", label: "크리에이터" },
        { id: "collabs", href: "/collabs", label: "크리에이터 협업" },
        { id: "brands", href: "/brands", label: "광고주" },
        { id: "campaigns", href: "/jobs", label: "광고주 캠페인" },
      ].map((item) => (
        <Link
          key={item.id}
          href={item.href}
          aria-current={active === item.id ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
