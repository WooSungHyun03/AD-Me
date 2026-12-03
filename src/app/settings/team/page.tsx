import { SettingsSection } from "../_shared/settings-section";
export const dynamic = "force-dynamic";
export const metadata = { title: "팀 설정", robots: { index: false } };
export default function Page() { return <SettingsSection section="team" />; }
