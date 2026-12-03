import { NextResponse } from "next/server";
import { z } from "zod";
import {
  apiRoute,
  fail,
  failDatabase,
  parseInput,
  requireContext,
} from "@/lib/api";
import { validateRecommendationAiResult } from "@/lib/brand-recommendation-ai";

export const GET = apiRoute(
  "intelligence.recommendation.get",
  async (request) => {
    const actor = await requireContext();
    if (actor.role !== "brand" && actor.role !== "creator")
      return fail("광고주 또는 인플루언서 계정에서 사용할 수 있습니다", 403);
    const id = parseInput(
      z.uuid(),
      new URL(request.url).searchParams.get("id"),
      "추천 요청 번호를 확인해주세요",
    );
    const { data, error } = await actor.db.rpc("brand_recommendation_get", {
      p_id: id,
    });
    if (error) failDatabase(error, "AI 추천 상태를 불러오지 못했습니다");
    const page = z
      .strictObject({
        id: z.uuid(),
        status: z.enum(["queued", "running", "done", "failed"]),
        candidateIds: z.array(z.string().min(1).max(120)).min(1).max(12),
        output: z.unknown().nullable(),
      })
      .safeParse(data);
    if (!page.success)
      return NextResponse.json(
        { id, status: "failed", output: null },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    const output =
      page.data.status === "done" && page.data.output
        ? validateRecommendationAiResult(
            page.data.output,
            page.data.candidateIds,
          )
        : null;
    return NextResponse.json(
      {
        id,
        status: output
          ? page.data.status
          : page.data.status === "done"
            ? "failed"
            : page.data.status,
        output,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  },
);
