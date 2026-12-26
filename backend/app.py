"""Small, operator-assisted card delivery API. Start with uvicorn app:app."""

import os
import secrets
import time
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import create_engine, delete, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.orm.exc import StaleDataError

from models import (
    Artwork,
    Base,
    Brief,
    Card,
    Change,
    Created,
    Link,
    Status,
    Version,
    WorkOrder,
)

SHELL = Path(__file__).with_name("delivery.html").read_text(encoding="utf-8")
LIFETIME = 30 * 24 * 60 * 60
BEARER = HTTPBearer(auto_error=False)


def now():
    return int(time.time())


def digest(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def create_app(database_url=None, public_url=None, operator_token=None):
    url = database_url or os.getenv("DATABASE_URL", "sqlite:///cards.sqlite3")
    origin = (public_url or os.getenv("CARD_ORIGIN", "http://127.0.0.1:8000")).rstrip(
        "/"
    )
    secret = operator_token or os.getenv("OPERATOR_TOKEN", "")
    engine = create_engine(url, hide_parameters=True, pool_pre_ping=True)
    sessions = sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def lifespan(app):
        Base.metadata.create_all(engine)
        try:
            yield
        finally:
            engine.dispose()

    api = FastAPI(title="Cards", version="0.1.0", lifespan=lifespan)

    @api.middleware("http")
    async def private_headers(request, call_next):
        response = await call_next(request)
        response.headers.update(
            {
                "Cache-Control": "private, no-store",
                "X-Robots-Tag": "noindex, nofollow, noarchive",
                "Referrer-Policy": "no-referrer",
                "X-Content-Type-Options": "nosniff",
                "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            }
        )
        return response

    @api.exception_handler(RequestValidationError)
    async def invalid_input(request, exc):
        # Omit the submitted values, which may contain a private story or key.
        return JSONResponse(
            status_code=422,
            content={
                "errors": [{"field": e["loc"], "type": e["type"]} for e in exc.errors()]
            },
        )

    def db():
        with sessions() as session:
            yield session

    def operator(auth: HTTPAuthorizationCredentials | None = Depends(BEARER)):
        if (
            len(secret) < 32
            or not auth
            or not secrets.compare_digest(digest(auth.credentials), digest(secret))
        ):
            raise HTTPException(403, "Operator access required")

    def get_card(card_id: str, session: Session = Depends(db)):
        card = session.get(Card, card_id)
        if not card or card.expires <= now():
            raise HTTPException(404, "Card unavailable")
        return card

    def owned(
        card: Card = Depends(get_card),
        auth: HTTPAuthorizationCredentials | None = Depends(BEARER),
    ):
        if not auth or not secrets.compare_digest(
            card.owner_hash, digest(auth.credentials)
        ):
            raise HTTPException(404, "Card unavailable")
        return card

    def status(card: Card):
        link = f"{origin}/c#{card.link_key}" if card.link_key else None
        return Status(
            id=card.id,
            state=card.state,
            revision=card.revision,
            expires_at=datetime.fromtimestamp(card.expires, UTC),
            preview_url=link if card.state == "preview" else None,
            share_url=link if card.state == "published" else None,
        )

    def require(card, version, *states):
        if card.revision != version.revision or card.state not in states:
            raise HTTPException(409, "Card changed. Refresh before continuing.")

    def commit(session):
        try:
            session.commit()
        except StaleDataError:
            raise HTTPException(
                409, "Card changed. Refresh before continuing."
            ) from None

    @api.get("/health")
    def health():
        return {"ok": True}

    @api.post("/v1/cards", status_code=201)
    def submit(brief: Brief, session: Session = Depends(db)) -> Created:
        token = secrets.token_urlsafe(32)
        card = Card(
            id=str(uuid4()),
            owner_hash=digest(token),
            brief=brief.model_dump(),
            expires=now() + LIFETIME,
        )
        session.add(card)
        commit(session)
        return Created(**status(card).model_dump(), owner_token=token)

    @api.get("/v1/cards/{card_id}")
    def read_status(card: Card = Depends(owned)) -> Status:
        return status(card)

    @api.get("/v1/operator/cards", dependencies=[Depends(operator)])
    def queue(session: Session = Depends(db)) -> list[Status]:
        """Oldest pending orders first. The list excludes brief text and artwork."""
        cards = session.scalars(
            select(Card)
            .where(
                Card.expires > now(), Card.state.in_(["submitted", "changes_requested"])
            )
            .order_by(Card.expires, Card.id)
            .limit(100)
        )
        return [status(card) for card in cards]

    @api.get("/v1/operator/cards/{card_id}", dependencies=[Depends(operator)])
    def work_order(card: Card = Depends(get_card)) -> WorkOrder:
        return WorkOrder(
            **status(card).model_dump(),
            brief=card.brief,
            change_request=card.change_request,
        )

    @api.put("/v1/operator/cards/{card_id}/preview", dependencies=[Depends(operator)])
    def upload(
        artwork: Artwork, card: Card = Depends(get_card), session: Session = Depends(db)
    ) -> Status:
        require(card, artwork, "submitted", "changes_requested", "preview")
        card.html = artwork.html
        card.state = "preview"
        card.revision += 1
        card.change_request = None
        card.link_key = secrets.token_urlsafe(32)
        commit(session)
        return status(card)

    @api.post("/v1/cards/{card_id}/changes")
    def changes(
        change: Change, card: Card = Depends(owned), session: Session = Depends(db)
    ) -> Status:
        require(card, change, "preview")
        card.state = "changes_requested"
        card.change_request = change.note
        card.link_key = None
        commit(session)
        return status(card)

    @api.post("/v1/cards/{card_id}/publish")
    def publish(
        version: Version, card: Card = Depends(owned), session: Session = Depends(db)
    ) -> Status:
        require(card, version, "preview", "revoked")
        card.state = "published"
        card.link_key = secrets.token_urlsafe(32)
        card.expires = now() + LIFETIME
        commit(session)
        return status(card)

    @api.post("/v1/cards/{card_id}/revoke")
    def revoke(
        version: Version, card: Card = Depends(owned), session: Session = Depends(db)
    ) -> Status:
        require(card, version, "published")
        card.state = "revoked"
        card.link_key = None
        commit(session)
        return status(card)

    @api.delete("/v1/cards/{card_id}", status_code=204)
    def remove(card: Card = Depends(owned), session: Session = Depends(db)):
        session.delete(card)
        commit(session)
        return Response(status_code=204)

    @api.post("/v1/operator/purge", dependencies=[Depends(operator)])
    def purge(session: Session = Depends(db)):
        count = session.execute(delete(Card).where(Card.expires <= now())).rowcount
        commit(session)
        return {"deleted": count}

    @api.get("/c", response_class=HTMLResponse)
    def delivery():
        return HTMLResponse(
            SHELL,
            headers={
                "Content-Security-Policy": (
                    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
                    "img-src data:; media-src data:; font-src data:; frame-src 'self'; "
                    "connect-src 'self'; base-uri 'none'; object-src 'none'; "
                    "form-action 'none'; frame-ancestors 'none'"
                )
            },
        )

    @api.post("/v1/open")
    def open_link(link: Link, session: Session = Depends(db)):
        html = session.scalar(
            select(Card.html).where(
                Card.link_key == link.key,
                Card.expires > now(),
                Card.state.in_(["preview", "published"]),
            )
        )
        if not html:
            raise HTTPException(404, "Card unavailable")
        return {"html": html}

    return api


app = create_app()
