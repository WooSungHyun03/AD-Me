"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentUser, configured, supabase } from "@/lib/supabase";
import { categories } from "@/lib/catalog";
import { detailsFromForm, postingDetailsSchema } from "@/lib/posting-details";
export async function createCollab(form: FormData) {
  const user = await currentUser();
  if (!user || !configured()) redirect("/login");
  const title = String(form.get("title") ?? "").trim(),
    description = String(form.get("description") ?? "").trim(),
    format = String(form.get("format") ?? "").trim(),
    recruit_until = String(form.get("recruit_until") ?? ""),
    picked = form.getAll("categories").map(String);
  if (
    title.length < 1 ||
    title.length > 80 ||
    description.length < 1 ||
    description.length > 2000 ||
    format.length < 1 ||
    format.length > 80 ||
    picked.length < 1 ||
    picked.length > 3 ||
    picked.some((x) => !(categories as string[]).includes(x)) ||
    !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(recruit_until)
  )
    throw new Error("입력 항목을 확인해주세요");
  const details = postingDetailsSchema.safeParse(detailsFromForm(form));
  if (!details.success) throw new Error("상세 모집 안내 항목을 확인해주세요");
  const db = await supabase();
  const { data, error } = await db
    .from("creator_collabs")
    .insert({
      owner_id: user.id,
      title,
      description,
      format,
      categories: picked,
      recruit_until,
      details: details.data,
    })
    .select("id")
    .single();
  if (error?.message === "COLLAB_CREDIT_REQUIRED")
    redirect("/collabs/new?need=collab_post");
  if (error) throw new Error("협업 모집을 저장하지 못했습니다");
  revalidatePath("/collabs");
  redirect(`/collabs/${data.id}`);
}
