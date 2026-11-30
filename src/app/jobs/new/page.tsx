import { redirect } from "next/navigation";
export default async function NewJob({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = await searchParams;
  const params = new URLSearchParams();
  for (const key of ["creator", "product"])
    if (typeof input[key] === "string") params.set(key, input[key]);
  redirect("/campaigns/new" + (params.size ? "?" + params.toString() : ""));
}
