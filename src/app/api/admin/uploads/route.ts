import { compatibleApiRoute } from "@/lib/api";
import { NextResponse } from "next/server";
import { reportError } from "@/lib/observability";
import { fail, safeOrigin } from "@/lib/api";
import { requireAdminContext } from "@/lib/admin";
import { storageAdmin, sweepUploads } from "@/lib/uploads";
// Admin-triggered cleanup of deleted and orphaned files.
 async function handlePOST(req: Request) {
  if (!safeOrigin(req)) return fail("허용되지 않은 요청입니다", 403);
  // Provisioned admin with a fresh OTP (aal2): a bare role check would let a stolen session run service-role jobs.
  await requireAdminContext();
  const admin = storageAdmin();
  if (!admin) return fail("파일 저장소가 설정되지 않았습니다", 503);
  try {
    return NextResponse.json({ ok: true, ...(await sweepUploads(admin)) });
  } catch (e) {
    await reportError(e, { route: "/api/admin/uploads" });
    return fail("정리 작업에 실패했습니다", 500);
  }
}

export const POST=compatibleApiRoute("src/app/api/admin/uploads/route.ts.POST",handlePOST);
