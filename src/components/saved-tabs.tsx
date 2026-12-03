import { PageHeader, Tabs } from "@/components/ws-ui";
import type { ReactNode } from "react";

export type SavedTab = "creators" | "groups" | "searches";
const TAB_TEXT: Record<SavedTab, string> = {
  creators: "저장한 크리에이터",
  groups: "후보 그룹",
  searches: "저장 검색",
};
const TAB_HREF: Record<SavedTab, string> = {
  creators: "/dashboard/saved",
  groups: "/lists",
  searches: "/saved-searches",
};

/** One header and tab row shared by the three saved-candidate pages (they used to be separate menu items). */
export function SavedHeader({
  active,
  actions,
  counts,
}: {
  active: SavedTab;
  actions?: ReactNode;
  counts?: Partial<Record<SavedTab, number>>;
}) {
  return (
    <>
      <PageHeader
        title="저장·후보"
        description="관심 있는 크리에이터를 저장하고 그룹으로 묶거나, 자주 쓰는 검색 조건을 보관합니다"
        actions={actions}
      />
      <Tabs
        label="저장·후보 보기"
        items={(Object.keys(TAB_TEXT) as SavedTab[]).map((k) => ({
          href: TAB_HREF[k],
          label: TAB_TEXT[k],
          count: counts?.[k],
          active: k === active,
        }))}
      />
    </>
  );
}
