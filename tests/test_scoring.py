import json
import os
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.analyze import router as analyze_router
from app.api.kline import router as kline_router
from app.api.upload import router as upload_router
from app.schemas.analyze import ExportRequest, KlineRequest
from app.services import deepseek
from app.services.kline_generator import generate_kline
from app.services.parser import parse_chat, parse_chat_with_stats
from app.services.relation import build_relation_index


def row(i, score=1):
    return {"id": i, "score": score, "dimension": "关心", "reason": "有一句问候"}


class InputTests(unittest.TestCase):
    def test_wechat_stacked_names_and_dates(self):
        text = (
            "\ufeff 云朵 \r\n2025年5月3日 8:02:01\r\n[图片] 海边.jpg\r\n\r\n"
            "余 光\n2025年5月3日 8:02\n第一行\n第二行\n"
            "云朵\n2025年5月3日 08:02:00\n[动画表情]\n"
            "余 光\n2025年5月3日 08:02\n[动画表情] 好耶\n"
            "2025-05-03 08:03 云朵：回见"
        )
        expected = [
            ("余 光", "2025-05-03 08:02", "第一行\n第二行"),
            ("云朵", "2025-05-03 08:02:00", "[动画表情]"),
            ("余 光", "2025-05-03 08:02", "[动画表情] 好耶"),
            ("云朵", "2025-05-03 08:02:01", "[图片] 海边.jpg"),
            ("云朵", "2025-05-03 08:03", "回见"),
        ]
        app = FastAPI()
        app.include_router(upload_router)
        app.include_router(kline_router)
        with TestClient(app) as client, patch.object(deepseek, "_score_chunk") as model:
            model.side_effect = lambda batch: [row(i) for i in reversed(batch)]
            for path in ("/upload", "/generate-kline"):
                response = client.post(path, files={"file": ("test.txt", text.encode())})
                self.assertEqual(response.status_code, 200, response.text)
                payload = response.json()
                self.assertEqual(payload["skipped"], 0)
                self.assertEqual([(m["sender"], m["time"], m["message"]) for m in payload["messages"]], expected)
            self.assertEqual(list(model.call_args.args[0].values()), [m[2] for m in expected])

    def test_stacked_invalid_calendar_cannot_swallow_next_message(self):
        messages, skipped = parse_chat_with_stats(
            "甲\n2025年2月29日 09:01\n坏日期\n乙\n2025年3月1日 09：02\n有效内容"
        )
        self.assertEqual(skipped, 3)
        self.assertEqual(messages, [{"sender": "乙", "time": "2025-03-01 09:02", "message": "有效内容"}])

    def test_mixed_formats_blank_lines_bom_and_order(self):
        text = (
            "\ufeff2025-06-02 9:00 甲：明天见\r\n\r\n"
            "2025/6/1 10:00 甲:记得吃饭\n"
            "小 乙  2025-06-01 8:00:00\n早安\n今天天晴\n"
            "2025-06-01 08:00 甲\n你也是\n"
        )
        messages, skipped = parse_chat_with_stats(text)
        self.assertEqual(skipped, 0)
        self.assertEqual([m["message"] for m in messages], ["早安\n今天天晴", "你也是", "记得吃饭", "明天见"])
        self.assertEqual(messages[0]["sender"], "小 乙")
        self.assertEqual(messages[0]["time"], "2025-06-01 08:00:00")
        self.assertEqual(messages, parse_chat(text))

    def test_bad_lines_counted_and_do_not_swallow_next_message(self):
        messages, skipped = parse_chat_with_stats(
            "前言\n2025-02-29 08:00 甲：无效日期\n2025-06-01 25:01 乙：无效时间\n"
            "甲 2025-06-01 10:01\n正文\n2025-06-01 8: 甲：错误格式\n"
            "甲 2025-06-01 10:02\n\n2025-06-01 10:03 乙：好呀\n"
        )
        self.assertEqual(skipped, 5)
        self.assertEqual([m["message"] for m in messages], ["正文", "好呀"])

    def test_upload_encodings_and_errors(self):
        app = FastAPI()
        app.include_router(upload_router)
        with TestClient(app) as client:
            for encoding in ("utf-8", "utf-8-sig", "gbk", "utf-16"):
                raw = "2025-06-01 8:00 小明：早安\n\n2025-06-01 9:00 小红：早安".encode(encoding)
                response = client.post("/upload", files={"file": ("chat.txt", raw)})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["count"], 2)
                self.assertEqual(response.json()["messages"][1]["sender"], "小红")
            for raw, status in ((b"", 422), (b"abc\x00abc", 400), (b"\xff", 400)):
                response = client.post("/upload", files={"file": ("chat.txt", raw)})
                self.assertEqual(response.status_code, status)
            with patch("app.services.parser.MAX_UPLOAD_BYTES", 2):
                response = client.post("/upload", files={"file": ("chat.txt", b"123")})
                self.assertEqual(response.status_code, 413)

    def test_external_request_is_strict_but_export_accepts_missing(self):
        base = {"time": "2025-06-01 08:00", "score": 0}
        for bad in ({"score": 99}, {"score": -6}, {"score": None}, {"score": True},
                    {"score": 1.0}, {"score": "1"}, {"dimension": "其它"},
                    {"time": "2025-02-29 09:00"}, {"time": "2025-01-01 25:00"}):
            with self.subTest(bad=bad), self.assertRaises(ValidationError):
                KlineRequest(messages=[{**base, **bad}])
        with self.assertRaises(ValidationError):
            KlineRequest(messages=[{"time": base["time"]}])
        exported = ExportRequest(messages=[{**base, "score": None}], index=[], kline=[])
        self.assertIsNone(exported.messages[0].score)

    def test_daily_values_use_chronological_cumulative_scores(self):
        data = [
            {"time": "2025-06-02 9:00", "score": 3},
            {"time": "2025-06-01 10:00", "score": -1},
            {"time": "2025-06-01 9:00:00", "score": -2},
            {"time": "2025-06-01 9:00", "score": 4},
            {"time": "2025-06-02 7:00", "score": None},
        ]
        points = build_relation_index(data)
        self.assertEqual([p["index"] for p in points], [-2, 2, 1, 4])
        bars = generate_kline(points)
        self.assertEqual([bar["close"] for bar in bars], [1, 4])
        self.assertEqual(bars[0], {"date": "2025-06-01", "open": -2, "low": -2, "high": 2, "close": 1})


class ModelTests(unittest.TestCase):
    def test_201_messages_missing_last_in_first_batch(self):
        def respond(batch):
            return [row(i, 5 if i == 200 else 1) for i in reversed(batch) if i != 199]

        progress = []
        with patch.object(deepseek, "_score_chunk", side_effect=respond) as request:
            scores = deepseek.score_messages_batch(
                [f"消息{i + 1}" for i in range(201)],
                chunk_size=200,
                on_progress=lambda n, total: progress.append((n, total)),
            )
        self.assertEqual(request.call_count, 3)
        self.assertIn({199: "消息200"}, [c.args[0] for c in request.call_args_list])
        self.assertIsNone(scores[199])
        self.assertEqual(scores[200]["score"], 5)
        self.assertEqual(progress[-1], (201, 201))

    def test_invalid_rows_and_duplicate_ids_retried_once(self):
        first = [
            row(0, 0), row(1), row(1, -1), row(2, 10), row(3, True),
            dict(row(4), reason="   "), dict(row(5), dimension="异常"),
            {"id": 6, "score": 1}, row(99), row("7"), row(8, "1"), row(9, 1.5),
        ]
        with patch.object(deepseek, "_score_chunk", side_effect=[first, [row(2, -5), row(0, 3)]]) as req:
            scores = deepseek.score_messages_batch(["问候"] * 10)
        self.assertEqual(set(req.call_args_list[1].args[0]), set(range(1, 10)))
        self.assertEqual(scores[0]["score"], 0)
        self.assertEqual(scores[2]["score"], -5)
        self.assertEqual(scores.count(None), 8)

    def test_timeout_and_cancellation(self):
        with patch.object(deepseek, "_score_chunk", side_effect=TimeoutError("private")) as req:
            scores = deepseek.score_messages_batch(["a", "b"])
            self.assertEqual(scores, [None, None])
            self.assertEqual(req.call_count, 2)
        stop = threading.Event()

        def cancel(_batch):
            stop.set()
            return []

        with patch.object(deepseek, "_score_chunk", side_effect=cancel) as req:
            scores = deepseek.score_messages_batch(["a", "b"], chunk_size=1, concurrency=1, cancelled=stop.is_set)
        self.assertEqual(scores, [None, None])
        self.assertEqual(req.call_count, 1)

    def test_fake_provider_client_and_ids(self):
        with patch.object(deepseek, "_client") as model:
            create = model.return_value.chat.completions.create
            body = json.dumps([row(1, -1), row(0, 2)])
            create.return_value.choices.__getitem__.return_value.message.content = "```json\n" + body + "\n```"
            results = deepseek.score_messages_batch(["a\nb", "c"])
            self.assertEqual([item["score"] for item in results], [2, -1])
            sent = json.loads(create.call_args.kwargs["messages"][1]["content"])
            self.assertEqual(sent, [{"id": 0, "message": "a\nb"}, {"id": 1, "message": "c"}])

    def test_single_route_invalid_missing_key_and_valid(self):
        app = FastAPI()
        app.include_router(analyze_router)
        with TestClient(app) as client:
            deepseek._client.cache_clear()
            with patch.dict(os.environ, {"DEEPSEEK_API_KEY": ""}):
                self.assertFalse(deepseek.is_configured())
                self.assertEqual(client.post("/analyze", json={"message": "早安"}).status_code, 503)
            with patch.object(deepseek, "_score_chunk", return_value=[row(0, 42)]):
                self.assertEqual(client.post("/analyze", json={"message": "早安"}).status_code, 502)
            with patch.object(deepseek, "_score_chunk", return_value=[row(0, 1)]):
                response = client.post("/analyze", json={"message": "早安"})
                self.assertEqual(response.json(), {"score": 1, "dimension": "关心", "reason": "有一句问候"})

    def test_global_concurrency_shared_across_calls(self):
        lock = threading.Lock()
        released = threading.Event()
        full = threading.Event()
        active = peak = 0

        def respond(batch):
            nonlocal active, peak
            with lock:
                active += 1
                peak = max(peak, active)
                if active == 5:
                    full.set()
            released.wait(3)
            with lock:
                active -= 1
            return [row(i) for i in batch]

        with patch.object(deepseek, "_score_chunk", side_effect=respond), ThreadPoolExecutor(3) as callers:
            calls = [callers.submit(deepseek.score_messages_batch, ["a"] * 6, 1) for _ in range(3)]
            self.assertTrue(full.wait(2))
            released.set()
            for call in calls:
                self.assertEqual(call.result(timeout=5).count(None), 0)
        self.assertEqual(peak, 5)


if __name__ == "__main__":
    unittest.main()
