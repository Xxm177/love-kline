"""Exercise HTTP contracts, queue lifetime and privacy without a network call."""

import io
import threading
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from openpyxl import load_workbook

from app.main import app
from app.services import task_manager as tasks


def chat(*lines: str) -> dict:
    return {"file": ("chat.txt", "\n".join(lines).encode(), "text/plain")}


def scored(ident: int, score: int = 2) -> dict:
    return {"id": ident, "score": score, "dimension": "支持", "reason": "鼓励对方"}


RECORD = "2025-06-02 7:00 小明：仅作测试的内容"


class TaskTest(unittest.TestCase):
    def setUp(self):
        self.mock = self.enterContext(patch("app.services.deepseek._score_chunk"))
        self.mock.side_effect = lambda batch: [scored(i) for i in batch]
        self.client = self.enterContext(TestClient(app, base_url="http://127.0.0.1:8765"))

    def start(self, *lines: str) -> str:
        post = self.client.post("/api/generate-kline-async", files=chat(*lines))
        self.assertEqual(post.status_code, 200, post.text)
        return "/api/task/" + post.json()["task_id"]

    def wait(self, path: str) -> dict:
        deadline = time.monotonic() + 4
        while time.monotonic() < deadline:
            task = self.client.get(path).json()
            if task["status"] not in ("pending", "processing"):
                return task
            time.sleep(0.01)
        self.fail("Worker did not finish within 4 seconds.")

    def test_health_and_origin_guard(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        with patch("app.main.is_configured", return_value=False):
            for path in ("/health", "/api/health"):
                self.assertEqual(self.client.get(path).json(), {"ai_available": False})
        for origin in ("http://127.0.0.1:8765", "http://localhost:3000"):
            r = self.client.post("/api/upload", files=chat(RECORD), headers={"Origin": origin})
            self.assertEqual(r.status_code, 200)
        r = self.client.post("/generate-kline", files=chat(RECORD),
                             headers={"Origin": "https://untrusted.invalid"})
        self.assertEqual(r.status_code, 403)
        self.assertNotIn("access-control-allow-origin", r.headers)
        self.mock.assert_not_called()

    def test_upload_limit(self):
        r = self.client.post("/api/generate-kline-async", files=chat(RECORD),
                             headers={"content-length": str(11 * 1024 * 1024)})
        self.assertEqual(r.status_code, 413)
        self.mock.assert_not_called()

    def test_missing_results_are_not_neutral_and_retry_only_rescores_missing(self):
        attempts = []

        def partial(batch):
            attempts.append(list(batch.values()))
            return [scored(i, 0 if msg == "中性" else 2)
                    for i, msg in reversed(batch.items()) if msg != "待补评"]

        self.mock.side_effect = partial
        lines = (RECORD, "跳过这一行", "2025-06-01 8:00 访客：待补评", "2025-06-01 9:00 访客：中性")
        sync = self.client.post("/generate-kline", files=chat(*lines)).json()
        path = self.start(*lines)
        task = self.wait(path)
        self.assertEqual(task["status"], "done")
        self.assertEqual(task["result"], sync)
        self.assertEqual([m["score"] for m in sync["messages"]], [None, 0, 2])
        self.assertEqual([p["index"] for p in sync["index"]], [0, 2])
        self.assertEqual([sync[k] for k in ("total", "scored", "missing", "skipped")], [3, 2, 1, 1])
        summary = self.client.get(path + "?summary=true&scores=true").json()["result"]
        self.assertNotIn("messages", summary)
        self.assertNotIn("index", summary)
        self.assertNotIn("仅作测试", str(summary))
        self.assertNotIn("鼓励对方", str(summary))
        self.assertEqual(summary["scores"][0], {"score": None, "dimension": ""})
        self.assertEqual(summary["stats"], {
            "positive": 1, "negative": 0, "neutral": 1, "dimensions": {"支持": 2}, "average": 1,
        })
        self.assertNotIn("scores", self.client.get(path + "?summary=true").json()["result"])
        attempts.clear()

        def retry(batch):
            attempts.append(list(batch.values()))
            return [scored(i, -1) for i in batch]

        self.mock.side_effect = retry
        self.assertEqual(self.client.post(path + "/retry").json(), {"task_id": task["task_id"]})
        done = self.wait(path)
        self.assertEqual(done["status"], "done")
        self.assertEqual(attempts, [["待补评"]])
        self.assertEqual(done["progress"], {"current": 1, "total": 1})
        self.assertEqual([p["index"] for p in done["result"]["index"]], [-1, -1, 1])
        self.assertEqual(done["result"]["missing"], 0)
        self.assertEqual(self.client.post(path + "/retry").status_code, 409)

    def test_timeout_and_bad_format_are_explicit_failures(self):
        self.mock.side_effect = TimeoutError("不得泄漏的服务错误")
        r = self.client.post("/generate-kline", files=chat(RECORD))
        self.assertEqual(r.status_code, 502)
        self.assertNotIn("不得泄漏", r.text)
        for line in (RECORD, "一行无效内容"):
            task = self.wait(self.start(line))
            self.assertEqual(task["status"], "error")
            self.assertIsNone(task["result"])
            self.assertTrue(task["error"])
            self.assertNotIn("不得泄漏", str(task))

    def test_pagination_preserves_cross_batch_identity(self):
        self.mock.side_effect = lambda batch: [
            scored(i, 5 if i == 200 else 1) for i in reversed(batch) if i != 199
        ]
        path = self.start(*(f"2025-06-01 8:00 小明：第{i + 1}条" for i in range(201)))
        task = self.wait(path + "?summary=true")
        self.assertEqual(task["result"]["missing"], 1)
        self.assertEqual(task["result"]["kline"][0]["close"], 204)
        page = self.client.get(path + "/messages?page=2&page_size=100").json()
        self.assertEqual(page["total"], 201)
        self.assertEqual(len(page["messages"]), 100)
        self.assertIsNone(page["messages"][-1]["score"])
        last = self.client.get(path + "/messages?page=3").json()["messages"]
        self.assertEqual([(m["message"], m["score"]) for m in last], [("第201条", 5)])
        self.assertEqual(self.client.get(path + "/messages?page_size=101").status_code, 422)

    def test_only_owner_can_read_retry_export_and_delete(self):
        path = self.start(RECORD)
        self.assertEqual(self.wait(path)["status"], "done")
        self.assertEqual(self.client.get(path).headers["cache-control"], "no-store")
        stranger = TestClient(app, base_url="http://127.0.0.1:8765")
        self.addCleanup(stranger.close)
        self.assertEqual(stranger.get(path).json()["status"], "not_found")
        self.assertEqual(stranger.get(path + "/messages").status_code, 404)
        self.assertEqual(stranger.get(path + "/export").status_code, 404)
        self.assertEqual(stranger.post(path + "/retry").status_code, 404)
        self.assertEqual(stranger.delete(path).status_code, 404)
        self.assertEqual(self.client.delete(path).json(), {"deleted": True})
        self.assertEqual(self.client.get(path).json()["status"], "not_found")

    def test_excel_text_is_never_a_formula(self):
        path = self.start("2025-06-02 8:20 =1+1：=2*3")
        task = self.wait(path)
        for r in (self.client.get(path + "/export"),
                  self.client.post("/export", json=task["result"])):
            self.assertEqual(r.status_code, 200)
            book = load_workbook(io.BytesIO(r.content))
            self.assertEqual(book.sheetnames, ["Message Analysis", "Relationship Index", "Kline"])
            self.assertEqual(book.active["B2"].data_type, "s")
            self.assertEqual(book.active["C2"].data_type, "s")
            self.assertEqual(book.active["C2"].value, "=2*3")
            book.close()

    def test_active_limit_and_cancellation(self):
        started = threading.Event()
        stopped = threading.Event()
        release = threading.Event()

        def stall(messages, *, cancelled, **_):
            started.set()
            while not release.wait(0.01):
                if cancelled():
                    stopped.set()
                    break
            return [None] * len(messages)

        with patch("app.api.kline.score_messages_batch", side_effect=stall):
            try:
                first = self.start(RECORD)
                self.assertTrue(started.wait(2))
                second = self.start(RECORD)
                r = self.client.post("/generate-kline-async", files=chat(RECORD))
                self.assertEqual(r.status_code, 429)
                self.assertEqual(self.client.delete(first).status_code, 200)
                self.assertTrue(stopped.wait(2))
                self.assertEqual(self.client.get(first).json()["status"], "not_found")
                self.client.delete(second)
            finally:
                release.set()


class LifetimeTest(unittest.TestCase):
    def tearDown(self):
        tasks.clear()

    def test_retention_starts_at_completion_or_failure(self):
        with patch.object(tasks, "time") as clock:
            clock.time.return_value = 0
            done, failed = tasks.create(), tasks.create()
            clock.time.return_value = 31 * 60
            tasks.cleanup()
            tasks.set_done(done, {"example": True})
            tasks.set_error(failed, "测试失败")
            clock.time.return_value += 1799
            self.assertEqual(tasks.get(done)["status"], "done")
            self.assertEqual(tasks.get(failed)["status"], "error")
            clock.time.return_value += 1
            self.assertIsNone(tasks.get(done))
            self.assertIsNone(tasks.get(failed))

    def test_background_cleanup_without_polling(self):
        with patch.object(tasks, "SWEEP_INTERVAL", 0.01), patch.object(tasks, "_TTL", 0.02):
            with TestClient(app):
                task_id = tasks.create()
                tasks.set_done(task_id, {})
                deadline = time.monotonic() + 2
                while task_id in tasks._tasks and time.monotonic() < deadline:
                    time.sleep(0.01)
                self.assertNotIn(task_id, tasks._tasks)


if __name__ == "__main__":
    unittest.main()
