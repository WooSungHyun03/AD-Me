import "server-only";
import { currentUser } from "./supabase";

export async function privateActivityAllowed() {
  const user = await currentUser();
  const account = process.env.ADME_ACTIVITY_ACCOUNT_ID;
  return Boolean(account && user?.id === account && user.email_confirmed_at);
}
