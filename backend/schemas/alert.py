from datetime import datetime

from schemas.common import OutModel


class AlertOut(OutModel):
    id: int
    type: str
    source: str
    title: str
    message: str
    is_read: bool
    created_at: datetime
