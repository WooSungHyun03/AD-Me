import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase";
import { WorkspaceFrame } from "@/components/workspace-frame";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await currentUser())) redirect("/login");
  return <WorkspaceFrame>{children}</WorkspaceFrame>;
}
