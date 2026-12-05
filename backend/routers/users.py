"""Profile, onboarding status and account deletion."""
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from core.security import verify_password
from core.timeutils import utcnow
from models import User
from schemas.auth import UserOut
from schemas.user import UserUpdateIn

router = APIRouter(prefix="/users", tags=["Users"])


class DeleteAccountIn(BaseModel):
    password: str


@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(data: UserUpdateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(user, key, value)
    db.commit()
    return user


@router.post("/me/onboarding-complete", response_model=UserOut)
def complete_onboarding(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.onboarded_at is None:
        user.onboarded_at = utcnow()
        db.commit()
    return user


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(data: DeleteAccountIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Permanently deletes the account and ALL financial data (cascade)."""
    if not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password is incorrect")
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
