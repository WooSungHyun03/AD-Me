import "server-only";
import { z } from "zod";
import { testProductSchema, testSkus } from "./billing";
import { getConfig } from "./config";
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
  const key = getConfig().testBillingClientKey;
  if (!key) return null;
  return {
    key,
    products: await getProductCatalog(),
  };
}
