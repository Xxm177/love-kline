from fastapi import APIRouter, File, HTTPException, UploadFile

from app.services.parser import parse_chat_with_stats, read_chat


router = APIRouter()


@router.post("/upload")
def upload_file(file: UploadFile = File(...)):
    messages, skipped = parse_chat_with_stats(read_chat(file))
    if not messages:
        raise HTTPException(422, "没有找到聊天记录。试试这种格式：2025-06-01 08:00 小明：早安")
    return {"count": len(messages), "messages": messages, "skipped": skipped}
