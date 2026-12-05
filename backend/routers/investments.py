"""Investment tracking CRUD."""
from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from models import Investment, User
from routers._crud import get_owned
from schemas.investment import InvestmentIn, InvestmentOut, InvestmentUpdateIn

router = APIRouter(prefix="/investments", tags=["Investments"])


@router.get("", response_model=list[InvestmentOut])
def list_investments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Investment).where(Investment.user_id == user.id).order_by(Investment.created_at.desc())).all()


@router.post("", response_model=InvestmentOut, status_code=status.HTTP_201_CREATED)
def create_investment(data: InvestmentIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    inv = Investment(user_id=user.id, **data.model_dump())
    db.add(inv)
    db.commit()
    return inv


@router.patch("/{investment_id}", response_model=InvestmentOut)
def update_investment(investment_id: int, data: InvestmentUpdateIn, user: User = Depends(get_current_user),
                      db: Session = Depends(get_db)):
    inv = get_owned(db, Investment, investment_id, user.id, "Investment")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(inv, key, value)
    db.commit()
    return inv


@router.delete("/{investment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_investment(investment_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(get_owned(db, Investment, investment_id, user.id, "Investment"))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
