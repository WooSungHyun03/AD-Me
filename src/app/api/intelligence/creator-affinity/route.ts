import { NextResponse } from "next/server";
import { z } from "zod";
import {
  apiRoute,
  fail,
  failDatabase,
  parseBody,
  parseInput,
  requireContext,
} from "@/lib/api";
import { creatorAffinityOutputSchema } from "@/lib/ai-review";

export const POST = apiRoute(
  "intelligence.creatorAffinity.post",
  async (request) => {
    // The database switch (resource_controls.llm_enabled) is the authority, like the advertiser recommendation.
    const context = await requireContext();
    if (context.role !== "creator" && context.role !== "brand")
      return fail("로그인한 계정에서 사용할 수 있습니다", 403);
    const tags = z.array(z.string().trim().min(1).max(50)).max(8).default([]);
    const body = await parseBody(
      request,
      z.strictObject({
        candidate: z.string().trim().min(1).max(120),
        requester: z.strictObject({ categories: tags, vibes: tags, formats: tags }).optional(),
      }),
      "크리에이터 후보를 확인해주세요",
    );
    // Creators with a saved profile use it; other accounts describe themselves with the form tags.
    const { data, error } =
      context.role === "creator" && !body.requester
        ? await context.db.rpc("creator_affinity_idea_create", { p_candidate: body.candidate })
        : await context.db.rpc("creator_affinity_idea_create_for", {
            p_candidate: body.candidate,
            p_requester: body.requester ?? {},
          });
    if (error?.message === "AI_ENTITLEMENT_REQUIRED")
      fail("무료 체험 3회를 모두 사용했습니다. AI 파트너 탐색권을 구매해주세요", 402);
    if (error)
      failDatabase(
        error,
        "AI 아이디어를 요청하지 못했습니다. 공개 프로필과 기능 상태를 확인해주세요",
      );
    if (typeof data !== "string")
      fail("AI 아이디어 요청을 접수하지 못했습니다", 503);
    return NextResponse.json(
      { id: z.uuid().parse(data) },
      { status: 202, headers: { "Cache-Control": "private, no-store" } },
    );
  },
);

export const GET = apiRoute(
  "intelligence.creatorAffinity.get",
  async (request) => {
    const context = await requireContext();
    if (context.role !== "creator" && context.role !== "brand")
      return fail("로그인한 계정에서 사용할 수 있습니다", 403);
    const id = parseInput(
      z.uuid(),
      new URL(request.url).searchParams.get("id"),
      "요청 번호를 확인해주세요",
    );
    const { data, error } = await context.db.rpc("creator_affinity_idea_get", {
      p_id: id,
    });
    if (error) failDatabase(error, "AI 아이디어 상태를 불러오지 못했습니다");
    const parsed = z
      .strictObject({
        id: z.uuid(),
        status: z.enum(["queued", "running", "done", "failed"]),
        output: creatorAffinityOutputSchema.nullable(),
      })
      .safeParse(data);
    if (!parsed.success) fail("AI 아이디어 응답을 확인할 수 없습니다", 503);
    return NextResponse.json(parsed.data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  },
);
