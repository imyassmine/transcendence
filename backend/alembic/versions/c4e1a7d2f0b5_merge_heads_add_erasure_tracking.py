"""merge scans and 2fa heads, add erasure tracking

Revision ID: c4e1a7d2f0b5
Revises: 8c79d3b9be99, 848352da8707
"""

import sqlalchemy as sa
from alembic import op

revision = "c4e1a7d2f0b5"
down_revision = ("8c79d3b9be99", "848352da8707")
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "organisations",
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "organisations",
        sa.Column("erased_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("organisations", "erased_at")
    op.drop_column("organisations", "requested_at")
