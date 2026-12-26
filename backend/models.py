"""Public API types and the private pilot record."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import JSON, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

State = Literal["submitted", "preview", "changes_requested", "published", "revoked"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Brief(Input):
    recipient: str = Field(min_length=1, max_length=120)
    story: str = Field(min_length=1, max_length=4000)
    sign_off: str = Field(min_length=1, max_length=200)
    tone: str = Field(default="", max_length=200)
    gift: str = Field(default="", max_length=500)
    avoid: str = Field(default="", max_length=500)
    language: str = Field(default="en", min_length=2, max_length=35)
    mode: Literal["voice", "text", "direct"] = "direct"


class Version(Input):
    revision: int = Field(ge=0, strict=True)


class Change(Version):
    note: str = Field(min_length=1, max_length=1500)


class Artwork(Version):
    html: str = Field(min_length=1, max_length=2_000_000)


class Link(Input):
    key: str = Field(pattern=r"^[a-zA-Z0-9_-]{43}$")


class Status(BaseModel):
    id: str
    state: State
    revision: int
    expires_at: datetime
    preview_url: str | None = None
    share_url: str | None = None


class Created(Status):
    owner_token: str


class WorkOrder(Status):
    brief: Brief
    change_request: str | None


class Base(DeclarativeBase):
    pass


class Card(Base):
    __tablename__ = "cards"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    owner_hash: Mapped[str] = mapped_column(String(64))
    brief: Mapped[dict] = mapped_column(JSON)
    state: Mapped[str] = mapped_column(String(24), default="submitted")
    revision: Mapped[int] = mapped_column(default=0)
    html: Mapped[str | None] = mapped_column(Text)
    change_request: Mapped[str | None] = mapped_column(Text)
    link_key: Mapped[str | None] = mapped_column(String(43), unique=True)
    expires: Mapped[int] = mapped_column(index=True)
    row_version: Mapped[int] = mapped_column()
    __mapper_args__ = {"version_id_col": row_version}
