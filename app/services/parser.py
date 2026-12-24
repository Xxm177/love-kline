import re

from fastapi import HTTPException, UploadFile

from app.schemas.analyze import TIME_PATTERN, normalize_time, time_key


MAX_UPLOAD_BYTES = 10 * 1024 * 1024
_TIME_FIRST = re.compile(rf"({TIME_PATTERN})\s+([^：:]{{1,128}}?)(?:[：:](.*))?")
_SENDER_FIRST = re.compile(rf"([^：:]{{1,128}}?)\s+({TIME_PATTERN})")
_SENDER_ONLY = re.compile(r"([^：:]{1,128})[：:]?")
_TIME_ONLY = re.compile(TIME_PATTERN)
_DATED_LINE = re.compile(r"(?:[^：:]{1,128}\s)?[【\[]?\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}")


def read_chat(file: UploadFile) -> str:
    """Read from a synchronous FastAPI route, with a bounded read even if size is unknown."""
    if file.size is not None and file.size > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "聊天记录不能超过 10 MB，请分成几份再试。")
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "聊天记录不能超过 10 MB，请分成几份再试。")
    encodings = ("utf-16",) if data.startswith((b"\xff\xfe", b"\xfe\xff")) else ("utf-8-sig", "gb18030")
    for encoding in encodings:
        try:
            text = data.decode(encoding)
        except UnicodeDecodeError:
            continue
        if not re.search(r"[\x00-\x08\x0e-\x1f]", text):
            return text
    raise HTTPException(400, "无法读取这份文件，请另存为 UTF-8 编码的 TXT 文件再试。")


def parse_chat_with_stats(text: str) -> tuple[list[dict], int]:
    """Read mixed single-line and WeChat block formats, counting skipped nonblank lines."""
    messages = []
    skipped = 0
    pending = None
    parts = []

    def finish_block():
        nonlocal pending, skipped
        if pending is None:
            return
        if parts:
            messages.append({**pending, "message": "\n".join(parts)})
        else:
            skipped += 1
        pending = None
        parts.clear()

    lines = text.removeprefix("\ufeff").splitlines()
    cursor = 0
    while cursor < len(lines):
        line = lines[cursor].strip()
        cursor += 1
        if not line:
            finish_block()
            continue

        content = None
        header_lines = 1
        if header := _TIME_FIRST.fullmatch(line):
            timestamp, sender, content = header.groups()
        elif header := _SENDER_FIRST.fullmatch(line):
            sender, timestamp = header.groups()
        elif (cursor < len(lines)
              and (sender_line := _SENDER_ONLY.fullmatch(line))
              and _TIME_ONLY.fullmatch(lines[cursor].strip())):
            # Look ahead before appending a potential nickname to the preceding body.
            sender = sender_line.group(1)
            timestamp = lines[cursor].strip()
            cursor += 1
            header_lines = 2
        elif _DATED_LINE.match(line):
            finish_block()
            skipped += 1
            continue
        else:
            if pending is None:
                skipped += 1
            else:
                parts.append(line)
            continue

        finish_block()
        try:
            timestamp = normalize_time(timestamp)
        except ValueError:
            skipped += header_lines
            continue
        sender = sender.strip()
        if not sender:
            skipped += 1
        elif not content:
            pending = {"time": timestamp, "sender": sender}
        else:
            messages.append({"time": timestamp, "sender": sender, "message": content.strip()})

    finish_block()
    messages.sort(key=lambda msg: time_key(msg["time"]))
    return messages, skipped


def parse_chat(text: str) -> list[dict]:
    return parse_chat_with_stats(text)[0]
