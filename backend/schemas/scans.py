from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ScanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    status: Literal["running", "completed", "failed"]
    error: str | None
    messages_scanned: int
    organisations_found: int
    organisations_new: int
    started_at: datetime
    finished_at: datetime | None
