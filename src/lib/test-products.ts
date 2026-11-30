import { privateActivityAllowed } from "./private-activity";
import "server-only";
import { z } from "zod";
import {
  assertTestClient,
  testProductSchema,
  testSkus,
  testSkuSchema,
  canPurchaseTestProduct,
} from "./billing";
import { getConfig } from "./config";
import { serverAdmin } from "./server-admin";
import { supabase } from "./supabase";

export async function getProductCatalog() {
  const db = await supabase();
  const { data, error } = await db
    .from("products")
    .select("sku,name,amount,role,days,credits")
    .in("sku", [...testSkus]);
  const products = z.array(testProductSchema).safeParse(data);
  if (error || !products.success) return [];
  const items = new Map(products.data.map((product) => [product.sku, product]));
  return testSkus.flatMap((sku) => {
    const product = items.get(sku);
    return product ? [product] : [];
  });
}

export async function getTestProducts() {
  const key =
    getConfig().testBillingClientKey ||
    ((await privateActivityAllowed())
      ? process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY
      : null);
  if (!key) return null;
  assertTestClient(key);
  return {
    key,
    products: (await getProductCatalog()).filter((p) =>
      canPurchaseTestProduct(p.sku),
    ),
  };
}

// The product table stays closed to anonymous users while checkout is disabled.
// The pricing page needs only the display amount, never an authenticated order.
export async function getPublicPrices() {
  const db = serverAdmin();
  if (!db) return [];
  const skus = testSkus.filter(
    (sku) => canPurchaseTestProduct(sku) && sku !== "job_application",
  );
  const { data, error } = await db
    .from("products")
    .select("sku,amount")
    .in("sku", skus);
  const prices = z
    .array(
      z.object({
        sku: testSkuSchema,
        amount: z.number().int().positive(),
      }),
    )
    .safeParse(data);
  return error || !prices.success ? [] : prices.data;
}
