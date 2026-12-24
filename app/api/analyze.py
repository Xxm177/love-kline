from fastapi import APIRouter, HTTPException

from app.schemas.analyze import AnalyzeRequest
from app.services.deepseek import NotConfigured, ScoringFailed, score_message

router = APIRouter()


@router.post("/analyze")
def analyze(data: AnalyzeRequest):
    try:
        return score_message(data.message)
    except NotConfigured as exc:
        raise HTTPException(503, str(exc)) from None
    except ScoringFailed as exc:
        raise HTTPException(502, str(exc)) from None
