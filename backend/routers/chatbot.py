"""FinBot chat endpoints."""
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, get_user_today
from core.rate_limit import limiter
from models import ChatMessage, User
from schemas.chat import ChatIn, ChatMessageOut
from schemas.common import Message
from services.ai import client, finbot

router = APIRouter(prefix="/chatbot", tags=["FinBot"])


@router.get("/status")
def status():
    return {"ai_available": client.is_configured()}


@router.post("/message", response_model=ChatMessageOut)
def send_message(data: ChatIn, user: User = Depends(get_current_user), today: date = Depends(get_user_today),
                 db: Session = Depends(get_db)):
    # Each message may cost an AI call: cap per minute and per day, per user.
    limiter.check(f"chat-min:{user.id}", limit=10, window_seconds=60)
    limiter.check(f"chat-day:{user.id}", limit=200, window_seconds=86400)
    return finbot.answer(db, user, data.message, today)


@router.get("/history", response_model=list[ChatMessageOut])
def history(limit: int = Query(default=100, ge=1, le=500), user: User = Depends(get_current_user),
            db: Session = Depends(get_db)):
    rows = db.scalars(select(ChatMessage).where(ChatMessage.user_id == user.id)
                      .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc()).limit(limit)).all()
    return list(reversed(rows))


@router.delete("/history", response_model=Message)
def clear_history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(delete(ChatMessage).where(ChatMessage.user_id == user.id))
    db.commit()
    return Message(message="Chat history cleared")
