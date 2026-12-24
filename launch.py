"""Run the optional AI service and the web interface in one local process."""

import asyncio
import getpass
import http.client
import json
import os
from pathlib import Path
import socket
import sys
import webbrowser

HOST = "127.0.0.1"
LEGACY_ENV = Path(r"D:\love-kline\.env")
KEY = "DEEPSEEK_API_KEY"


def choose_key() -> None:
    from dotenv import dotenv_values

    from app.services.deepseek import is_configured

    if is_configured() or not sys.stdin.isatty():
        return
    print("AI 精读需要 DeepSeek 密钥，使用时可能产生费用。密钥仅在本次运行中使用。")
    if LEGACY_ENV.is_file():
        print(f"发现原版配置文件 {LEGACY_ENV}")
        choice = input("输入 1 同意仅本次沿用原版密钥，输入 2 自己填写，直接回车跳过。").strip()
        if choice == "1":
            try:
                old_key = dotenv_values(LEGACY_ENV, encoding="utf-8-sig", interpolate=False).get(KEY)
            except (OSError, UnicodeError):
                old_key = None
            if old_key:
                os.environ[KEY] = old_key.strip()
                if is_configured():
                    return
            print("原版配置中未找到可用密钥。")
        elif choice != "2":
            return
    entered = getpass.getpass("请输入 DeepSeek 密钥（输入时不显示，直接回车跳过）。").strip()
    if entered:
        os.environ[KEY] = entered


def open_browser(url: str) -> None:
    # A newly launched browser should not inherit the model credential.
    key = os.environ.pop(KEY, None)
    try:
        if not webbrowser.open(url):
            print("请在浏览器里打开上方地址。")
    except (OSError, webbrowser.Error):
        print("请在浏览器里打开上方地址。")
    finally:
        if key is not None:
            os.environ[KEY] = key


def check_server(port: int) -> None:
    """Check the actual loopback server without a browser, proxy or model call."""
    conn = http.client.HTTPConnection(HOST, port, timeout=5)
    try:
        conn.request("GET", "/")
        page = conn.getresponse()
        if page.status != 200 or page.headers.get_content_type() != "text/html" or not page.read():
            raise RuntimeError("页面加载失败")
        conn.request("GET", "/api/health")
        health = conn.getresponse()
        if health.status != 200 or json.loads(health.read()) != {"ai_available": False}:
            raise RuntimeError("服务检查失败")
    finally:
        conn.close()


async def serve(app, check: bool) -> None:
    import uvicorn

    config = uvicorn.Config(app, host=HOST, port=0, workers=1, access_log=False,
                            log_level="warning", proxy_headers=False)
    server = uvicorn.Server(config)
    # Keep the socket bound from port selection to shutdown, even if two copies start.
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind((HOST, 0))
        port = sock.getsockname()[1]
        url = f"http://{HOST}:{port}/"
        running = asyncio.create_task(server.serve(sockets=[sock]))
        try:
            while not server.started:
                if running.done():
                    await running
                    raise RuntimeError("服务未启动")
                await asyncio.sleep(0.03)
            if check:
                await asyncio.to_thread(check_server, port)
                print(f"页面和服务检查通过，正在关闭 {url}")
                return
            print(f"心动曲线已启动  {url}")
            print("使用时请保留这个窗口。关闭窗口或按 Ctrl+C 即可停止服务。")
            open_browser(url)
            await running
        finally:
            server.should_exit = True
            await running


def main() -> int:
    check = "--check" in sys.argv[1:]
    if check:
        os.environ[KEY] = ""
        os.environ["PYTHON_DOTENV_DISABLED"] = "1"
    else:
        print("正在准备心动曲线，请稍等。")
    if sys.version_info < (3, 13):
        return 42
    try:
        import uvicorn  # noqa: F401 - verify the runtime before requesting any credential
        from app.main import app, _DIST, _SINGLE
        from app.services.deepseek import is_configured
    except (ImportError, RuntimeError):
        return 42
    if not _SINGLE.is_file() and not (_DIST / "index.html").is_file():
        print("没有找到「心动曲线.html」，请将它和启动文件放在同一个文件夹内。")
        return 1
    if not check:
        choose_key()
        if not is_configured():
            print("已跳过密钥设置，本次可以使用本机分析。")
    asyncio.run(serve(app, check))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyboardInterrupt, EOFError):
        print("\n已退出心动曲线。")
    except Exception:
        print("启动没有完成。请确认文件夹内容完整，或双击「心动曲线.html」使用本机分析。")
        sys.exit(1)
