"""add totp fields to users

Revision ID: 848352da8707
Revises: b2f9a3ccdd4a
Create Date: 2026-11-29 01:32:26.191589

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "848352da8707"
down_revision: Union[str, Sequence[str], None] = "b2f9a3ccdd4a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        "users",
        sa.Column("totp_secret_enc", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column(
            "totp_enabled",
            sa.Boolean(),
            server_default=sa.false(),
            nullable=False,
        ),
    )
    op.add_column(
        "users", sa.Column("totp_last_step", sa.Integer(), nullable=True),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("users", "totp_secret_enc")
    op.drop_column("users", "totp_enabled")
    op.drop_column("users", "totp_last_step")
