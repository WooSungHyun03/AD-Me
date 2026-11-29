import { NextResponse } from "next/server";
import { apiRoute, failDatabase, requireContext } from "@/lib/api";

// This endpoint only supplies header presentation state; authorization remains server-side.
export const GET = apiRoute("navigation.get", async () => {
  const context = await requireContext();
  const { data, error } = await context.db
    .from("profiles")
    .select("name")
    .eq("id", context.user.id)
    .maybeSingle();
  if (error) failDatabase(error, "계정 정보를 불러오지 못했습니다.");
  return NextResponse.json({
    id: context.user.id,
    name: data?.name ?? context.user.email ?? "내 계정",
    email: context.user.email ?? "",
    role: context.role,
  });
});
