import { myAdvertiser } from "@/lib/advertiser";
import { CampaignForm } from "@/components/campaign-form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { context } from "@/lib/api";
import { ModeRequired } from "@/components/mode-switch";
export default async function NewCampaign({
  searchParams,
}: {
  searchParams: Promise<{
    creator?: string | string[];
    product?: string | string[];
  }>;
}) {
  const { creator, product } = await searchParams;
  const c = await context();
  if (!c) redirect("/login?next=/campaigns/new");
  if (c.role !== "brand")
    return (
      <section className="wrap">
        <ModeRequired
          need="brand"
          next="/campaigns/new"
          title="캠페인은 광고주 모드에서 작성할 수 있어요"
          description="같은 계정으로 모드만 바꾸면 바로 캠페인을 만들 수 있습니다."
        />
        <p><Link href="/jobs">캠페인 탐색</Link></p>
      </section>
    );
  if (!(await myAdvertiser(c.db)).registered)
    return <section className="wrap"><h1 className="page-title">캠페인을 작성하려면 광고주 등록이 필요합니다</h1><p>광고사 이름을 등록하면 캠페인에 광고주 정보가 표시됩니다</p><Link className="button primary" href="/settings/advertiser?required=campaign">광고주 등록하기</Link></section>;
  const { data: products } = await c.db
    .from("brand_products")
    .select("id,name")
    .order("created_at", { ascending: false })
    .limit(100);
  const selected =
    typeof product === "string" && /^[a-f0-9-]{36}$/.test(product)
      ? await c.db
          .from("brand_products")
          .select("name")
          .eq("id", product)
          .maybeSingle()
      : null;
  const creatorId =
    typeof creator === "string" && /^user-[a-f0-9-]{36}$/.test(creator)
      ? creator
      : undefined;
  return (
    <section className="wrap">
      <span className="eyebrow">Start a collaboration</span>
      <h1 className="page-title">어떤 이야기를 전하고 싶나요?</h1>
      <p>
        브리프를 구체적으로 작성할수록 추천의 이유가 명확해집니다. 저장에는
        브랜드 로그인이 필요합니다
      </p>
      <CampaignForm
        creatorId={creatorId}
        productName={selected?.data?.name}
        products={products ?? []}
      />
    </section>
  );
}
