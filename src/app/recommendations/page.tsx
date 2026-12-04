import { redirect } from "next/navigation";

export const metadata = {
  title: "AI 추천",
  alternates: { canonical: "/recommendations" },
};

/** One account, one set of AI recommendations: the old advertiser/creator modes land on the matching page. */
export default async function Recommendations({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  redirect(query.mode === "advertiser" ? "/recommendations/product-influencers" : "/recommendations/ad-partners");
}
