import re

from fastapi import HTTPException, UploadFile

from app.schemas.analyze import TIME_PATTERN, normalize_time, time_key


MAX_UPLOAD_BYTES = 10 * 1024 * 1024
_TIME_FIRST = re.compile(rf"({TIME_PATTERN})\s+([^：:]{{1,128}}?)(?:[：:](.*))?")
_SENDER_FIRST = re.compile(rf"([^：:]{{1,128}}?)\s+({TIME_PATTERN})(?:(?:\s*[：:]|\s+)(.*))?")
_SENDER_ONLY = re.compile(r"([^：:]{1,128})[：:]?")
_TIME_ONLY = re.compile(TIME_PATTERN)
_DATED_LINE = re.compile(r"(?:[^：:]{1,128}\s)?[【\[]?\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}")
_MEDIA_BODY = re.compile(
    r"\[(?:图片|照片|动画表情|视频|文件|image|photo|sticker|video|file)\]"
    r"|\d{4}[-.年]\d{1,2}[-.月]\d{1,2}[^：:/\\]*\.(?:jpe?g|png|gif|webp|bmp|heic)$",
    re.IGNORECASE,
)
_COPY_MARKS = str.maketrans("", "", "\u200b\u200e\u200f\ufeff")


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

    lines = text.translate(_COPY_MARKS).splitlines()
    cursor = 0
    while cursor < len(lines):
        line = lines[cursor].strip()
        cursor += 1
        if not line:
            finish_block()
            continue
        # A media filename may start with a date, even right after "[图片]".
        # Keep it with the current chat instead of starting a broken header.
        if pending is not None and _MEDIA_BODY.match(line):
            parts.append(line)
            continue

        content = None
        header_lines = 1
        time_first = _TIME_FIRST.fullmatch(line)
        if time_first:
            timestamp, sender, content = time_first.groups()
        elif header := _SENDER_FIRST.fullmatch(line):
            sender, timestamp, content = header.groups()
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

        try:
            timestamp = normalize_time(timestamp)
        except ValueError:
            finish_block()
            skipped += header_lines
            continue
        sender = sender.strip()
        if not sender:
            finish_block()
            skipped += 1
            continue

        # WeChat may put the forwarding header and original on separate lines.
        # A valid original header replaces only a still-empty outer header.
        if not parts:
            pending = None
        finish_block()
        content = (content or "").strip()
        # It can also flatten several forwards into one physical line.
        # Only unwrap complete messages with a valid timestamp.
        for _ in range(4):
            if _MEDIA_BODY.match(content):
                break
            inner = _SENDER_FIRST.fullmatch(content)
            if not inner or not inner[3] or not inner[3].strip():
                break
            try:
                inner_time = normalize_time(inner[2])
            except ValueError:
                break
            sender, timestamp, content = inner[1].strip(), inner_time, inner[3].strip()

        if time_first and content:
            messages.append({"time": timestamp, "sender": sender, "message": content})
        else:
            pending = {"time": timestamp, "sender": sender}
            if content:
                parts.append(content)

    finish_block()
    messages.sort(key=lambda msg: time_key(msg["time"]))
    return messages, skipped


def parse_chat(text: str) -> list[dict]:
    return parse_chat_with_stats(text)[0]
