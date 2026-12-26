import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.upload import router
from app.services.parser import parse_chat_with_stats


class NestedForwardTests(unittest.TestCase):
    def test_forwarded_media_keeps_neighbouring_text_urls_and_date_like_filenames(self):
        sample = (
            "小风\n2025年7月6日 11:21\n"
            "小鸟 2025年7月6日 9:10 一起去海边吧\n"
            "小橙 2025年7月6日 9:11 [图片]\n"
            "小橙\n2025年7月6日 9:12\n[图片] 2025-07-06_091200.jpg\n"
            "小鸟 2025年7月6日 9:13 https://example.org/2025-07-06.png\n"
            "小橙\n2025年7月6日 9:14\n2025-07-06_091400.PNG\n"
            "小橙 2025年7月6日 9:15 [Photo] 2025-07-06 09:14 picture.jpg\n"
            "小鸟 2025年7月6日 9:16 See you there!"
        )
        rows, skipped = parse_chat_with_stats(sample)
        self.assertEqual(skipped, 0)
        self.assertEqual([(r["sender"], r["time"][11:], r["message"]) for r in rows], [
            ("小鸟", "09:10", "一起去海边吧"),
            ("小橙", "09:11", "[图片]"),
            ("小橙", "09:12", "[图片] 2025-07-06_091200.jpg"),
            ("小鸟", "09:13", "https://example.org/2025-07-06.png"),
            ("小橙", "09:14", "2025-07-06_091400.PNG"),
            ("小橙", "09:15", "[Photo] 2025-07-06 09:14 picture.jpg"),
            ("小鸟", "09:16", "See you there!"),
        ])

    def test_mobile_forward_preserves_original_authors_times_and_continuations(self):
        wrapper = "小风\r\n2025年7月6日 11:21\r\n"
        sample = (
            wrapper + "小鸟 2025年7月6日 09:15 一起去公园吧\r\n带上相机\r\n\r\n"
            + wrapper + "青 橙\u200b　2025年7月6日　9：14：02　 明天有空吗\r\n"
            + wrapper + "小鸟 2025年7月6日 9:15：[动画表情]\r\n"
            + wrapper + "这句是我自己写的"
        )
        app = FastAPI()
        app.include_router(router)
        with TestClient(app) as client:
            response = client.post("/upload", files={"file": ("forward.txt", sample.encode())})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "count": 4, "skipped": 0,
            "messages": [
                {"sender": "青 橙", "time": "2025-07-06 09:14:02", "message": "明天有空吗"},
                {"sender": "小鸟", "time": "2025-07-06 09:15", "message": "一起去公园吧\n带上相机"},
                {"sender": "小鸟", "time": "2025-07-06 09:15", "message": "[动画表情]"},
                {"sender": "小风", "time": "2025-07-06 11:21", "message": "这句是我自己写的"},
            ],
        })

    def test_single_line_multiple_layers_and_adjacent_originals(self):
        sample = (
            "小风 2025-07-06 11:21 小叶 2025/7/6 11:03 小鸟 2025年7月6日 9:14 早安\n"
            "小风\n2025年7月6日 11:22\n"
            "青橙\n2025年7月6日 9:15\n好呀\n"
            "小鸟 2025/7/6 9:16   ： 请看 https://example.org/abc\n"
            "2025-07-06 09:18 青橙：收到"
        )
        self.assertEqual(parse_chat_with_stats(sample), ([
            {"sender": "小鸟", "time": "2025-07-06 09:14", "message": "早安"},
            {"sender": "青橙", "time": "2025-07-06 09:15", "message": "好呀"},
            {"sender": "小鸟", "time": "2025-07-06 09:16", "message": "请看 https://example.org/abc"},
            {"sender": "青橙", "time": "2025-07-06 09:18", "message": "收到"},
        ], 0))

    def test_invalid_or_empty_date_like_body_is_not_an_inline_forward(self):
        for body in ["会议 2025-02-29 10:10 另行通知", "约在 2025年7月6日 9:14"]:
            self.assertEqual(parse_chat_with_stats("橘子 2025-07-06 08:01 " + body), ([
                {"sender": "橘子", "time": "2025-07-06 08:01", "message": body},
            ], 0))
        self.assertEqual(parse_chat_with_stats("小鸟\n2025年7月6日 9:15\n青橙 2025/7/6 25:04 无效"), ([], 2))
