import { privateActivityAllowed } from "@/lib/private-activity";
import { getConfig } from "@/lib/config";
import { getPublicPrices, getTestProducts } from "@/lib/test-products";
import { PricingPlans } from "@/components/pricing-plans";
import { currentUser, supabase } from "@/lib/supabase";

// D002: prices must match the DB snapshot used by server orders, not a build-time render.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "요금제",
  alternates: { canonical: "/pricing" },
};

export default async function Pricing() {
  const user = await currentUser();
  let verifiedCreator = false;
  if (user) {
    const db = await supabase();
    const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role === "creator") {
      const { data: channels } = await db.rpc("ops_own_channels");
      verifiedCreator = Array.isArray(channels) && (channels as {verified?:boolean}[]).some((row) => row.verified);
    }
  }
  const demo =
    getConfig().serviceMode === "test_demo" || (await privateActivityAllowed());
  const test = demo ? await getTestProducts() : null;
  const catalog = test?.products.length
    ? []
    : await getPublicPrices().catch(() => []);
  // Checkout opens in the database; signed-out visitors see the buy path once it is on.
  let billingOpen = false;
  try {
    billingOpen = (await (await supabase()).rpc("test_billing_available")).data === true;
  } catch {
    billingOpen = false;
  }
  return <PricingPlans test={test} catalog={catalog} verifiedCreator={verifiedCreator} billingOpen={billingOpen} />;
}
