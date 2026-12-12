"""Allow patient self-registration without asserting nurse identity verification.

Revision ID: c28091ab1003
Revises: b1743f91a002
"""
from alembic import op
import sqlalchemy as sa

revision = 'c28091ab1003'
down_revision = 'b1743f91a002'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('visits', sa.Column('registration_name', sa.String(150), nullable=True))
    op.add_column('visits', sa.Column('registration_language', sa.String(2), nullable=True))
    with op.batch_alter_table('registration_confirmations') as batch:
        batch.alter_column('confirmed_by', existing_type=sa.String(36), nullable=True)
        batch.add_column(sa.Column('browser_owner', sa.String(36), nullable=True))


def downgrade():
    connection = op.get_bind()
    if connection.execute(sa.text('SELECT count(*) FROM registration_confirmations WHERE confirmed_by IS NULL')).scalar():
        raise RuntimeError('Self-registered visits exist. Downgrade would lose registration provenance; preserve these records before reverting.')
    with op.batch_alter_table('registration_confirmations') as batch:
        batch.drop_column('browser_owner')
        batch.alter_column('confirmed_by', existing_type=sa.String(36), nullable=False)
    op.drop_column('visits', 'registration_language')
    op.drop_column('visits', 'registration_name')
