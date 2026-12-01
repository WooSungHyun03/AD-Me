import { redirect } from "next/navigation";

// The former pass-based channel search was replaced by the AI discovery page.
export default function Explore() {
  redirect("/recommendations");
}
