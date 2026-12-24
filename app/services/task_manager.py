"""Single-process, in-memory analysis queue. Never persist chat text or cookies."""

import secrets
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

_TTL = 30 * 60
SWEEP_INTERVAL = 30
_MAX_TASKS = 24
_MAX_ACTIVE_PER_SESSION = 2
_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="love-kline")
# Limit queued work too. Deleting a job signals cancellation but does not free
# its slot until the worker has actually stopped.
_slots = threading.BoundedSemaphore(6)
_lock = threading.Lock()


class Busy(Exception):
    pass


class NotFound(Exception):
    pass


class RetryUnavailable(Exception):
    pass


@dataclass(slots=True)
class _Task:
    owner: str
    text: str | None = None
    status: str = "pending"
    current: int = 0
    total: int = 0
    result: dict | None = None
    error: str | None = None
    finished_at: float | None = None
    cancelled: threading.Event = field(default_factory=threading.Event)


_tasks: dict[str, _Task] = {}


def _expired(task: _Task, now: float) -> bool:
    return task.finished_at is not None and now - task.finished_at >= _TTL


def _owned(task_id: str, owner: str) -> _Task | None:
    task = _tasks.get(task_id)
    if task and _expired(task, time.time()):
        del _tasks[task_id]
        return None
    return task if task and owner == task.owner else None


def cleanup() -> None:
    with _lock:
        now = time.time()
        for task_id, task in list(_tasks.items()):
            if _expired(task, now):
                del _tasks[task_id]


def clear() -> None:
    with _lock:
        for task in _tasks.values():
            task.cancelled.set()
        _tasks.clear()


def _new(owner: str, text: str | None) -> str:
    if len(_tasks) >= _MAX_TASKS:
        raise Busy
    task_id = secrets.token_hex(16)
    _tasks[task_id] = _Task(owner=owner, text=text)
    return task_id


def create(owner: str = "") -> str:
    """Create an entry for a task run by the caller."""
    cleanup()
    with _lock:
        return _new(owner, None)


Worker = Callable[[str, str | None, dict | None, Callable[[], bool]], None]


def enqueue(owner: str, worker: Worker, *, text: str | None = None,
            retry_id: str | None = None) -> str:
    cleanup()
    with _lock:
        previous = None
        if retry_id is not None:
            previous = _owned(retry_id, owner)
            if previous is None:
                raise NotFound
            if previous.finished_at is None or not previous.result or not previous.result["missing"]:
                raise RetryUnavailable
        active = sum(t.owner == owner and t.finished_at is None for t in _tasks.values())
        if active >= _MAX_ACTIVE_PER_SESSION or not _slots.acquire(blocking=False):
            raise Busy

        task_id = None
        try:
            if previous is not None:
                task_id = retry_id
                _tasks[task_id] = _Task(owner=owner, result=previous.result)
            else:
                task_id = _new(owner, text)
            # Only enqueue the ID, so deleting a pending task frees its text.
            _pool.submit(_run, task_id, worker)
            return task_id
        except Exception:
            _slots.release()
            if previous is not None:
                _tasks[retry_id] = previous
            elif task_id is not None:
                _tasks.pop(task_id, None)
            raise


def _run(task_id: str, worker: Worker) -> None:
    try:
        with _lock:
            task = _tasks.get(task_id)
            if task is None:
                return
            task.status = "processing"
            text, task.text = task.text, None
        worker(task_id, text, task.result, task.cancelled.is_set)
    except Exception:
        # Never expose a provider exception, uploaded content or API key.
        set_error(task_id, "这次分析没有完成，请稍后重试。")
    finally:
        _slots.release()


def update_progress(task_id: str, current: int, total: int) -> None:
    with _lock:
        task = _tasks.get(task_id)
        if task and task.finished_at is None:
            task.status = "processing"
            task.current, task.total = current, total


def set_done(task_id: str, result: dict) -> None:
    with _lock:
        task = _tasks.get(task_id)
        if task:
            task.status = "done"
            task.current = task.total
            task.result = result
            task.finished_at = time.time()


def set_error(task_id: str, error: str) -> None:
    with _lock:
        task = _tasks.get(task_id)
        if task:
            task.status = "error"
            task.error = error
            task.finished_at = time.time()


def get(task_id: str, owner: str = "") -> dict | None:
    with _lock:
        task = _owned(task_id, owner)
        if task is None:
            return None
        return {
            "task_id": task_id,
            "status": task.status,
            "progress": {"current": task.current, "total": task.total},
            "result": task.result if task.finished_at is not None else None,
            "error": task.error,
        }


def delete(task_id: str, owner: str) -> bool:
    with _lock:
        task = _owned(task_id, owner)
        if task is None:
            return False
        task.cancelled.set()
        del _tasks[task_id]
        return True
