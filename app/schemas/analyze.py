import re
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints


TIME_PATTERN = (
    r"[0-9]{4}(?:-[0-9]{1,2}-[0-9]{1,2}|/[0-9]{1,2}/[0-9]{1,2}|年[0-9]{1,2}月[0-9]{1,2}日)"
    r"\s+[0-9]{1,2}[:：][0-9]{2}(?:[:：][0-9]{2})?"
)


def normalize_time(value: str) -> str:
    if not re.fullmatch(TIME_PATTERN, value):
        raise ValueError("时间格式应为 2025-06-01 08:00 或 2025-06-01 08:00:00")
    day, clock = value.split()
    day = day.removesuffix("日").replace("年", "-").replace("月", "-").replace("/", "-")
    fields = [int(x) for x in day.split("-") + clock.replace("：", ":").split(":")]
    instant = datetime(*fields)
    return instant.isoformat(sep=" ", timespec="seconds" if len(fields) == 6 else "minutes")


def time_key(normalized: str) -> str:
    # Treat 08:00 and 08:00:00 as equal so the stable sort preserves source order.
    return normalized + ":00" if len(normalized) == 16 else normalized


ChatTime = Annotated[str, AfterValidator(normalize_time)]
Score = Annotated[int, Field(strict=True, ge=-5, le=5)]
Dimension = Literal["关心", "亲密", "幽默", "冲突", "冷漠", "支持", "理解", "承诺", "分享", "赞美"]


class ModelScore(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: int = Field(strict=True, ge=0)
    score: Score
    dimension: Dimension
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class AnalyzeRequest(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=16_000)]


class ScoredMessage(BaseModel):
    time: ChatTime
    sender: str = ""
    message: str = ""
    score: Score
    dimension: Dimension | Literal["", "中性"] = ""
    reason: str = ""


class ResultMessage(ScoredMessage):
    # None indicates an unavailable score. It must never count as a neutral message.
    score: Score | None


class KlineRequest(BaseModel):
    messages: list[ScoredMessage] = Field(min_length=1)


class IndexPoint(BaseModel):
    time: ChatTime
    index: int


class KlineBar(BaseModel):
    date: date
    open: int
    high: int
    low: int
    close: int


class ExportRequest(BaseModel):
    messages: list[ResultMessage]
    index: list[IndexPoint]
    kline: list[KlineBar]


class GenerateKlineResponse(ExportRequest):
    total: int
    scored: int
    missing: int
    skipped: int
