import { SettingsSection } from "./_shared/settings-section";
import { SettingsLegacyHash } from "./settings-legacy-hash";

export const metadata = { title: "설정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// The settings home is the account tab; every section shares the workspace shell and sub-navigation.
export default function Settings() {
  return (
    <>
      <SettingsLegacyHash />
      <SettingsSection section="account" />
    </>
  );
}
