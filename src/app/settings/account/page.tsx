import { SettingsSection } from "../_shared/settings-section";
export const metadata = { title: "계정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default function Page() { return <SettingsSection section="account" />; }
