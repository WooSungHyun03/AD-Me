import "server-only";
import { currentUser } from "./supabase";

export async function privateActivityAllowed() {
  const user = await currentUser();
  return Boolean(user?.email_confirmed_at);
}
