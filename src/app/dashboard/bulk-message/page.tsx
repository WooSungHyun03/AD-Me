import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase";
import { BulkMessageManager } from "@/components/bulk-message-manager";
import "../../features.css";
export default async function BulkMessagePage({searchParams}:{searchParams:Promise<{creator?:string}>}) {
  const user=await currentUser(); if(!user) redirect("/login?next=/dashboard/bulk-message");
  const params=await searchParams;
  return <section className="figma-width bulk-message-page"><BulkMessageManager initialCreator={params.creator}/></section>;
}
