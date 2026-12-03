import { AccountFrame } from "@/components/account-frame";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AccountFrame>{children}</AccountFrame>;
}
