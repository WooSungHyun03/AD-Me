"""Strict local-model recommendation contract; no provider/network requests."""
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("worker", Path(__file__).resolve().parents[1] / "scripts/intelligence_worker.py")
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)
SOURCE = {
    "brief": {"category": "음식", "format": "제품 리뷰", "preferences": ["자연스러움"]},
    "candidates": [
        {"id": "c-11111111-1111-4111-8111-111111111111", "kind": "registered", "name": "가상 푸드 크리에이터", "categories": ["푸드"], "vibes": ["자연스러움"], "formats": ["제품 리뷰"], "subscribers": None, "averageViews": None},
        {"id": "UC" + "a" * 22, "kind": "directory", "name": "공개 음식 채널", "categories": ["음식"], "vibes": [], "formats": [], "subscribers": 1200, "averageViews": 900},
    ],
    "sourceVersion": "f" * 64,
}


def reply(items):
    return {"model": worker.MODEL, "done": True, "done_reason": "stop", "prompt_eval_count": 250,
            "eval_count": 100, "total_duration": 1500000000,
            "message": {"content": json.dumps({"items": items}, ensure_ascii=False)}}


def valid_items():
    return [
        {"id": SOURCE["candidates"][1]["id"], "reason": "공개 음식 채널은 음식 주제와 공개 분류가 맞아 살펴볼 만해요"},
        {"id": SOURCE["candidates"][0]["id"], "reason": "가상 푸드 크리에이터는 푸드 분야와 자연스러운 분위기, 제품 리뷰 형식이 맞아요"},
    ]


class BrandRecommendationWorker(unittest.TestCase):
    def test_reorders_exact_candidate_set_and_returns_provenance(self):
        with patch.object(worker, "model_request", return_value=reply(valid_items())) as call:
            output = worker.brand_recommendation(SOURCE)
        self.assertEqual([item["id"] for item in output["items"]], [SOURCE["candidates"][1]["id"], SOURCE["candidates"][0]["id"]])
        self.assertEqual(output["model"], "qwen3:14b-q4_K_M")
        self.assertEqual(output["runtimeVersion"], "ollama-qwen3-14b-gpu-v3")
        self.assertEqual(output["sourceVersion"], SOURCE["sourceVersion"])
        prompt = call.call_args.kwargs["payload"]["messages"][1]["content"]
        self.assertNotIn("owner_id", prompt)

    def test_rejects_added_missing_duplicate_or_ungrounded_candidates(self):
        good = valid_items()
        invalid = [
            [{**good[0], "id": "invented"}, good[1]],
            [good[0], good[0]],
            [good[0]],
            [{**good[0], "reason": "새로운 협업 방향을 함께 상의해보면 좋을 것 같아요"}, good[1]],
        ]
        for items in invalid:
            with self.subTest(items=items), patch.object(worker, "model_request", return_value=reply(items)):
                with self.assertRaisesRegex(worker.WorkerError, "RECOMMENDATION_INVALID_OUTPUT"):
                    worker.brand_recommendation(SOURCE)

    def test_rejects_invented_numbers_metrics_contact_and_private_input_before_model_call(self):
        good = valid_items()
        invalid_reasons = [
            "음식 분야라서 조회수 100만을 기대할 수 있는 후보로 추천해요",
            "푸드 분야라 구독자 반응이 높을 것 같은 채널이에요",
            "음식 관련 제품 리뷰를 이메일로 연락해 함께 제작해보세요",
        ]
        for reason in invalid_reasons:
            with self.subTest(reason=reason), patch.object(worker, "model_request", return_value=reply([{**good[0], "reason": reason}, good[1]])):
                with self.assertRaisesRegex(worker.WorkerError, "RECOMMENDATION_INVALID_OUTPUT"):
                    worker.brand_recommendation(SOURCE)
        for malformed in [{**SOURCE, "owner_id": "private"}, {**SOURCE, "candidates": [{**SOURCE["candidates"][0], "name": "name@example.test"}]}]:
            with self.subTest(malformed=malformed), patch.object(worker, "model_request") as call:
                with self.assertRaisesRegex(worker.WorkerError, "RECOMMENDATION_INPUT_INVALID"):
                    worker.brand_recommendation(malformed)
                call.assert_not_called()

    def test_process_requires_claimed_source_version_and_valid_lease(self):
        job = {"kind": "brand_recommendation", "id": "fictional", "lease": "lease",
               "sourceVersion": SOURCE["sourceVersion"], "recommendationSource": SOURCE}
        with patch.object(worker, "rpc", side_effect=[True, True]), patch.object(worker, "brand_recommendation", return_value={"ok": True}) as inference:
            self.assertEqual(worker.process(job), {"ok": True})
            self.assertEqual(inference.call_count, 1)
        with patch.object(worker, "rpc", return_value=False), patch.object(worker, "brand_recommendation") as inference:
            with self.assertRaisesRegex(worker.WorkerError, "LEASE_LOST"):
                worker.process(job)
            inference.assert_not_called()


if __name__ == "__main__":
    unittest.main()
