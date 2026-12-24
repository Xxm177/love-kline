"""Run from the project root with a fresh frontend build, Node, Playwright and Chrome."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import threading
import time

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["DEEPSEEK_API_KEY"] = ""
os.environ["PYTHON_DOTENV_DISABLED"] = "1"
from app import main
from app.services import deepseek
from app.api import kline

attempts = 0
read_upload = kline.read_chat
redacted_uploads = []

def check_upload(file):
    text = read_upload(file)
    if "漏评" in text:
        assert "电话" in text and "[电话]" in text
        assert not any(name in text for name in ("13812345678", "小葵", "阿树"))
        redacted_uploads.append(True)
    return text

def fixture(chunk):
    global attempts
    result = []
    for i, text in reversed(chunk.items()):
        if "漏评" in text:
            attempts += 1
            if attempts < 3:
                continue
        if "全部失败" in text:
            continue
        if "等待取消" in text:
            time.sleep(0.7)
        result.append(dict(id=i, score=1, dimension="支持", reason="模拟理由"))
    return result

if __name__ == "__main__":
    main.is_configured = lambda: True
    deepseek._score_chunk = fixture
    kline.read_chat = check_upload
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{sock.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config(main.app, log_level="warning", access_log=False))
        thread = threading.Thread(target=server.run, kwargs={"sockets":[sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(100):
                if server.started:
                    break
                time.sleep(0.05)
            assert server.started
            subprocess.run(["node", "frontend/tests/browser.cjs", url], cwd=ROOT, check=True, timeout=110)
            assert redacted_uploads == [True]
        finally:
            server.should_exit = True
            thread.join(timeout=8)
