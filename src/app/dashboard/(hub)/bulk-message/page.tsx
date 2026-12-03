import { redirect } from "next/navigation";
import { currentUser, supabase } from "@/lib/supabase";
import { BulkOutreach } from "@/components/bulk-outreach";
import "../../../features.css";

export const metadata = { title: "일괄 발송", robots: { index: false } };

export default async function BulkMessagePage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/dashboard/bulk-message");
  const { data } = await (await supabase()).from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (data?.role !== "brand" && data?.role !== "creator") redirect("/dashboard");
  return <section className="bulk-message-page"><BulkOutreach role={data.role} /></section>;
}
