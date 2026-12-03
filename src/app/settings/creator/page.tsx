import { SettingsSection } from "../_shared/settings-section";
export const metadata = { title: "인플루언서 프로필", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default function Page() { return <SettingsSection section="creator" />; }
