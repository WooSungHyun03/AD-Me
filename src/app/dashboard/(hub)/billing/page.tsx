import { redirect } from "next/navigation";

// Billing is an account matter and lives with the settings.
export default function Page() {
  redirect("/settings/billing");
}
