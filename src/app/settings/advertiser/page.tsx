import { SettingsSection } from "../_shared/settings-section";
export const metadata = { title: "광고주 프로필", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default function Page() { return <SettingsSection section="advertiser" />; }
