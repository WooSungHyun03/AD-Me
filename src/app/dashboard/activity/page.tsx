import { redirect } from "next/navigation";
export default function Activity() {
  // Preserve the old entry point; every account now uses the same searchable board.
  redirect("/jobs");
}
