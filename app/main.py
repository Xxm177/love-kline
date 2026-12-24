import asyncio
import os
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.analyze import router as analyze_router
from app.api.export import router as export_router
from app.api.kline import router as kline_router
from app.api.upload import router as upload_router
from app.services import task_manager
from app.services.deepseek import is_configured
from app.services.parser import MAX_UPLOAD_BYTES

_ROOT = Path(__file__).resolve().parent.parent
_DIST = _ROOT / "frontend" / "dist"
_SINGLE = _ROOT / "心动曲线.html"
_ORIGINS = {"http://localhost:3000", "http://127.0.0.1:3000"}
_ORIGINS.update(
    origin.strip().rstrip("/") for origin in os.getenv("LOVE_KLINE_ORIGINS", "").split(",")
    if origin.strip().startswith(("https://", "http://"))
)
_UPLOAD_PATHS = {"/upload", "/generate-kline", "/generate-kline-async"}


async def _sweep() -> None:
    while True:
        await asyncio.sleep(task_manager.SWEEP_INTERVAL)
        task_manager.cleanup()


@asynccontextmanager
async def _lifespan(_: FastAPI):
    cleaner = asyncio.create_task(_sweep())
    try:
        yield
    finally:
        cleaner.cancel()
        with suppress(asyncio.CancelledError):
            await cleaner
        task_manager.clear()


class RequestGuard:
    """Check browser origins and bound uploads before multipart parsing."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request = Request(scope)
        origin = request.headers.get("origin")
        same_origin = f"{request.url.scheme}://{request.url.netloc}"
        if origin and origin != same_origin and origin not in _ORIGINS:
            await JSONResponse({"detail": "请从本应用页面发起请求。"}, 403)(scope, receive, send)
            return

        path = request.url.path.removeprefix("/api").rstrip("/")
        # Allow multipart headers in addition to the per-file limit in read_chat.
        limit = MAX_UPLOAD_BYTES + 64 * 1024 if path in _UPLOAD_PATHS else 64 * 1024 * 1024
        detail = "聊天记录不能超过 10 MB，请分成几份再试。" if path in _UPLOAD_PATHS else "请求过大，请分批处理。"
        length = request.headers.get("content-length")
        if length and (not length.isdigit() or len(length) > 10 or int(length) > limit):
            await JSONResponse({"detail": detail}, 413)(scope, receive, send)
            return

        received = 0

        async def bounded_receive() -> Message:
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > limit:
                raise HTTPException(413, detail)
            return message

        async def private_send(message: Message) -> None:
            if message["type"] == "http.response.start" and not path.startswith("/assets/"):
                MutableHeaders(scope=message)["Cache-Control"] = "no-store"
            await send(message)

        await self.app(scope, bounded_receive, private_send)


app = FastAPI(title="Love Kline", lifespan=_lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(_ORIGINS),
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)
app.add_middleware(RequestGuard)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    # Do not echo message content, credentials or invalid input back in errors.
    details = [
        {key: error[key] for key in ("loc", "msg", "type")} for error in exc.errors()[:10]
    ]
    return JSONResponse({"detail": details}, 422)


api = APIRouter()
api.include_router(upload_router)
api.include_router(analyze_router)
api.include_router(kline_router)
api.include_router(export_router)


@api.get("/health")
def health():
    return {"ai_available": is_configured()}


app.include_router(api)
# The built frontend calls /api directly. The Vite dev proxy strips the prefix.
app.include_router(api, prefix="/api", include_in_schema=False)


@app.get("/")
def root():
    if (_DIST / "index.html").is_file():
        return FileResponse(_DIST / "index.html")
    if _SINGLE.is_file():
        return FileResponse(_SINGLE, media_type="text/html")
    return {"message": "Love Kline is running"}


if (_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=_DIST / "assets"), name="assets")
