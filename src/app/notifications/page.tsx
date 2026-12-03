import { redirect } from "next/navigation";

// There is no separate inbox: notifications are the feed at the bottom of the workspace overview.
export const metadata = { title: "알림", robots: { index: false } };
export default function Notifications() {
  redirect("/dashboard#notifications");
}
