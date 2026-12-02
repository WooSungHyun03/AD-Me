import { WorkspaceFrame } from "@/components/workspace-frame";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <WorkspaceFrame>{children}</WorkspaceFrame>;
}
