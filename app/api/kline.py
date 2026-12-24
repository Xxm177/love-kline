import re
import secrets
from collections import Counter
from collections.abc import Callable
from concurrent.futures import CancelledError
from threading import BoundedSemaphore

from fastapi import APIRouter, File, HTTPException, Query, Request, Response, UploadFile

from app.api.export import excel_response
from app.schemas.analyze import GenerateKlineResponse, KlineRequest
from app.services import task_manager
from app.services.deepseek import NotConfigured, score_messages_batch
from app.services.kline_generator import generate_kline
from app.services.parser import parse_chat_with_stats, read_chat
from app.services.relation import build_relation_index

router = APIRouter()
_COOKIE = "love_kline_session"
_NOT_FOUND = "任务不存在或已过期，请重新分析。"
_BUSY = "正在分析的记录较多，请稍后再试。"
_FAILED = "没有消息获得评分，请检查 AI 配置和网络后重试。"
_sync_slots = BoundedSemaphore(2)


@router.post("/kline")
def create_kline(data: KlineRequest) -> dict:
    index = build_relation_index([m.model_dump() for m in data.messages])
    return {"index": index, "kline": generate_kline(index)}


def _score(
    text: str | None,
    previous: dict | None = None,
    on_progress: Callable[[int, int], None] | None = None,
    cancelled: Callable[[], bool] = lambda: False,
) -> dict:
    if previous is None:
        messages, skipped = parse_chat_with_stats(text or "")
        if not messages:
            raise HTTPException(400, "没有识别到聊天记录，请检查时间和发送者格式。")
    else:
        # Never modify the previous result in place while a retry is running.
        messages, skipped = previous["messages"].copy(), previous["skipped"]

    positions = [i for i, row in enumerate(messages) if row.get("score") is None]
    if on_progress:
        on_progress(0, len(positions))
    if cancelled():
        raise CancelledError
    try:
        scores = score_messages_batch(
            [messages[i]["message"] for i in positions],
            on_progress=on_progress,
            cancelled=cancelled,
        )
    except NotConfigured as exc:
        raise HTTPException(503, str(exc)) from None
    except Exception:
        raise HTTPException(502, _FAILED) from None
    if cancelled():
        raise CancelledError
    # The scoring service validates IDs and returns a slot for every input.
    # A contract violation must not silently shift subsequent scores.
    if len(scores) != len(positions):
        raise HTTPException(502, _FAILED)
    for i, score in zip(positions, scores, strict=True):
        messages[i] = {
            **messages[i],
            "score": score["score"] if score else None,
            "dimension": score["dimension"] if score else "",
            "reason": score["reason"] if score else "",
        }

    index = build_relation_index(messages)
    if not index:
        raise HTTPException(502, _FAILED)
    return {
        "messages": messages,
        "index": index,
        "kline": generate_kline(index),
        "total": len(messages),
        "scored": len(index),
        "missing": len(messages) - len(index),
        "skipped": skipped,
    }


@router.post("/generate-kline", response_model=GenerateKlineResponse)
def generate_kline_full(file: UploadFile = File(...)) -> dict:
    if not _sync_slots.acquire(blocking=False):
        raise HTTPException(429, _BUSY)
    try:
        return _score(read_chat(file))
    finally:
        _sync_slots.release()


def _process_in_background(task_id: str, text: str | None, previous: dict | None,
                           cancelled: Callable[[], bool]) -> None:
    def progress(current: int, total: int) -> None:
        task_manager.update_progress(task_id, current, total)

    try:
        result = _score(text, previous, progress, cancelled)
    except CancelledError:
        return
    except HTTPException as exc:
        task_manager.set_error(task_id, exc.detail)
    else:
        task_manager.set_done(task_id, result)


def _owner(request: Request) -> str:
    return request.cookies.get(_COOKIE, "")


def _enqueue(owner: str, *, text: str | None = None, retry_id: str | None = None) -> dict:
    try:
        task_id = task_manager.enqueue(owner, _process_in_background, text=text, retry_id=retry_id)
    except task_manager.NotFound:
        raise HTTPException(404, _NOT_FOUND) from None
    except task_manager.RetryUnavailable:
        raise HTTPException(409, "请等任务完成后再补评未评分的消息。") from None
    except task_manager.Busy:
        raise HTTPException(429, _BUSY, headers={"Retry-After": "10"}) from None
    return {"task_id": task_id}


@router.post("/generate-kline-async")
def generate_kline_async(request: Request, response: Response, file: UploadFile = File(...)) -> dict:
    owner = _owner(request)
    if not re.fullmatch(r"[A-Za-z0-9_-]{43}", owner):
        owner = secrets.token_urlsafe(32)
        response.set_cookie(_COOKIE, owner, httponly=True, samesite="strict",
                            secure=request.url.scheme == "https")
    return _enqueue(owner, text=read_chat(file))


def _summary(result: dict, scores: bool) -> dict:
    summary = {k: v for k, v in result.items() if k not in ("messages", "index")}
    messages = result["messages"]
    scored = [m for m in messages if m["score"] is not None]
    summary["stats"] = {
        "positive": sum(m["score"] > 0 for m in scored),
        "negative": sum(m["score"] < 0 for m in scored),
        "neutral": sum(m["score"] == 0 for m in scored),
        "dimensions": dict(Counter(m["dimension"] for m in scored)),
        "average": sum(m["score"] for m in scored) / len(scored),
    }
    if scores:
        summary["scores"] = [
            {"score": m["score"], "dimension": m["dimension"]} for m in messages
        ]
    return summary


@router.get("/task/{task_id}")
def get_task_status(task_id: str, request: Request, summary: bool = False,
                    scores: bool = False) -> dict:
    task = task_manager.get(task_id, _owner(request))
    if task is None:
        return {"task_id": task_id, "status": "not_found", "error": _NOT_FOUND,
                "progress": {"current": 0, "total": 0}, "result": None}
    if summary and task["result"]:
        task["result"] = _summary(task["result"], scores)
    return task


def _result(task_id: str, request: Request) -> dict:
    task = task_manager.get(task_id, _owner(request))
    if task is None:
        raise HTTPException(404, _NOT_FOUND)
    if task["result"] is None:
        raise HTTPException(409, "这份记录还没有分析结果。")
    return task["result"]


@router.get("/task/{task_id}/messages")
def get_messages(task_id: str, request: Request, page: int = Query(1, ge=1),
                 page_size: int = Query(100, ge=1, le=100)) -> dict:
    messages = _result(task_id, request)["messages"]
    start = (page - 1) * page_size
    return {"page": page, "page_size": page_size, "total": len(messages),
            "messages": messages[start:start + page_size]}


@router.get("/task/{task_id}/export")
def export_task(task_id: str, request: Request):
    return excel_response(_result(task_id, request))


@router.post("/task/{task_id}/retry")
def retry_task(task_id: str, request: Request) -> dict:
    return _enqueue(_owner(request), retry_id=task_id)


@router.delete("/task/{task_id}")
def delete_task(task_id: str, request: Request) -> dict:
    if not task_manager.delete(task_id, _owner(request)):
        raise HTTPException(404, _NOT_FOUND)
    return {"deleted": True}
