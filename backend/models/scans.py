from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import UUID as SQLUUID
from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from db import Base


class Scans(Base):
    __tablename__ = "scans"
    __table_args__ = (
        Index(
            "uq_scans_running",
            "user_id",
            unique=True,
            postgresql_where=text("status = 'running'"),
        ),
    )
    id: Mapped[UUID] = mapped_column(SQLUUID, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(12), nullable=False, default="running"
    )
    error: Mapped[str | None] = mapped_column(String(40), nullable=True)
    messages_scanned: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0
    )
    organisations_found: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0
    )
    organisations_new: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
