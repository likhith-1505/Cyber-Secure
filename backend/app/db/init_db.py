from app.db.base import Base
from app.db.session import engine

# Import models so SQLAlchemy metadata is populated before create_all.
from app.models import Alert, Device, Event  # noqa: F401


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
