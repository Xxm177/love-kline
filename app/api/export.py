from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.schemas.analyze import ExportRequest
from app.services.exporter import export_to_excel

router = APIRouter()


def excel_response(data: dict) -> StreamingResponse:
    buffer = export_to_excel(data["messages"], data["index"], data["kline"])
    return StreamingResponse(
        iter(lambda: buffer.read(64 * 1024), b""),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=love_kline.xlsx"},
    )


@router.post("/export")
def export_excel(data: ExportRequest):
    return excel_response(data.model_dump(mode="json"))
