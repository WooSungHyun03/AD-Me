"""Provider-free tests for bounded creator affinity model jobs."""
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("adme_worker", Path(__file__).resolve().parents[1] / "scripts/intelligence_worker.py")
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)
VERSION = "a" * 64
INPUT = {
    "requester": {"categories": ["뷰티·패션"], "vibes": ["차분함"], "formats": ["브이로그"]},
    "candidate": {"categories": ["뷰티·패션"], "vibes": ["자연스러움"], "formats": ["숏폼"]},
    "sourceVersion": VERSION,
}


def model_reply(idea):
    return {
        "model": worker.MODEL, "done": True, "done_reason": "stop",
        "prompt_eval_count": 100, "eval_count": 50, "total_duration": 500000000,
        "message": {"content": json.dumps({"idea": idea}, ensure_ascii=False)},
    }


class CreatorAffinityWorker(unittest.TestCase):
    def test_valid_idea_is_source_versioned_and_labeled_with_model_metadata(self):
        idea = "뷰티·패션 주제로 브이로그와 숏폼을 연결해 각자의 차분함과 자연스러움을 살린 공동 루틴 콘텐츠를 제안해보세요"
        with patch.object(worker, "model_request", return_value=model_reply(idea)) as call:
            output = worker.affinity_idea(json.dumps(INPUT, ensure_ascii=False))
        self.assertEqual(output["idea"], idea)
        self.assertEqual(output["sourceVersion"], VERSION)
        self.assertEqual(output["promptVersion"], "creator-affinity-v1")
        self.assertEqual(call.call_args.args[0], "/api/chat")
        prompt = call.call_args.kwargs["payload"]["messages"][1]["content"]
        self.assertNotIn(VERSION, prompt)

    def test_rejects_numbers_contact_details_and_unsupported_audience_claims(self):
        invalid = [
            "뷰티·패션 콘텐츠를 함께 만들어 100만 조회를 목표로 하는 브이로그 공동 기획을 제안해보세요",
            "뷰티·패션 브이로그를 함께 기획하고 이메일로 연락해 일정을 조율하는 협업을 제안해보세요",
            "뷰티·패션 브이로그를 시청자에게 소개하면 고객 반응과 매출이 높아지는 공동 콘텐츠를 제안해보세요",
        ]
        for idea in invalid:
            with self.subTest(idea=idea), patch.object(worker, "model_request", return_value=model_reply(idea)):
                with self.assertRaisesRegex(worker.WorkerError, "MODEL_INVALID_OUTPUT"):
                    worker.affinity_idea(INPUT)

    def test_rejects_ungrounded_or_malformed_input_before_model_call(self):
        for data in [
            {**INPUT, "owner_id": "private"},
            {**INPUT, "requester": {**INPUT["requester"], "vibes": ["e-mail@example.com"]}},
            {**INPUT, "sourceVersion": "bad"},
        ]:
            with self.subTest(data=data), patch.object(worker, "model_request") as call:
                with self.assertRaisesRegex(worker.WorkerError, "MODEL_INPUT_INVALID"):
                    worker.affinity_idea(data)
                call.assert_not_called()

    def test_process_checks_lease_before_model_call(self):
        job = {"kind": "creator_affinity", "input": json.dumps(INPUT), "id": "fixture", "lease": "fixture-lease"}
        with patch.object(worker, "rpc", return_value=False), patch.object(worker, "model_request") as call:
            with self.assertRaisesRegex(worker.WorkerError, "LEASE_LOST"):
                worker.process(job)
            call.assert_not_called()


if __name__ == "__main__":
    unittest.main()
