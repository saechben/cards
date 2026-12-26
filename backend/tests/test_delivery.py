import secrets
from urllib.parse import urlsplit

import pytest
from fastapi.testclient import TestClient

import app

BRIEF = dict(recipient="Mara", story="A pastry detour", sign_off="Luca", mode="voice")
HTML = "<h1>A pastry detour</h1>"
OPS = secrets.token_urlsafe(32)
ADMIN = {"Authorization": f"Bearer {OPS}"}


@pytest.fixture
def client(tmp_path):
    api = app.create_app(f"sqlite:///{tmp_path}/pilot.db", "https://cards.example", OPS)
    with TestClient(api) as client:
        yield client


@pytest.fixture
def order(client):
    response = client.post("/v1/cards", json=BRIEF)
    assert response.status_code == 201
    body = response.json()
    assert body["state"] == "submitted" and not body["share_url"]
    return body["id"], {"Authorization": "Bearer " + body["owner_token"]}


def upload(client, cid, revision=0, html=HTML):
    return client.put(
        f"/v1/operator/cards/{cid}/preview",
        headers=ADMIN,
        json={"revision": revision, "html": html},
    )


def load(client, url):
    link = urlsplit(url)
    assert link.netloc == "cards.example" and link.path == "/c" and not link.query
    return client.post("/v1/open", json={"key": link.fragment})


def test_recipient_handoff(client, order):
    cid, owner = order
    path = "/v1/cards/" + cid
    result = upload(client, cid).json()
    preview = result["preview_url"]
    assert result["revision"] == 1 and not result["share_url"]
    assert load(client, preview).json() == {"html": HTML}
    shared = client.post(path + "/publish", headers=owner, json={"revision": 1}).json()
    url = shared["share_url"]
    assert url != preview and not shared["preview_url"]
    assert load(client, preview).status_code == 404
    assert client.get(path, headers=owner).json() == shared
    shell = client.get("/c")
    assert "Mara" not in shell.text and "A pastry detour" not in shell.text
    assert "no-store" in shell.headers["cache-control"]
    assert "frame-ancestors 'none'" in shell.headers["content-security-policy"]
    for _ in range(2):
        response = load(client, url)
        assert response.json() == {"html": HTML}
        assert "no-store" in response.headers["cache-control"]
    assert upload(client, cid, 1).status_code == 409
    assert (
        client.post(path + "/revoke", headers=owner, json={"revision": 1}).status_code
        == 200
    )
    assert load(client, url).status_code == 404
    fresh = client.post(path + "/publish", headers=owner, json={"revision": 1}).json()[
        "share_url"
    ]
    assert fresh != url and load(client, url).status_code == 404
    assert load(client, fresh).status_code == 200
    assert client.delete(path, headers=owner).status_code == 204
    assert load(client, fresh).status_code == 404


def test_revisions(client, order):
    cid, owner = order
    path = "/v1/cards/" + cid
    queue = "/v1/operator/cards"
    assert client.get(queue, headers=ADMIN).json()[0]["id"] == cid
    assert (
        client.post(path + "/publish", headers=owner, json={"revision": 0}).status_code
        == 409
    )
    old = upload(client, cid).json()["preview_url"]
    assert client.get(queue, headers=ADMIN).json() == []
    assert (
        client.post(
            path + "/changes", headers=owner, json={"revision": 1, "note": "Shorten it"}
        ).status_code
        == 200
    )
    assert load(client, old).status_code == 404
    work = client.get(queue + "/" + cid, headers=ADMIN).json()
    assert work["change_request"] == "Shorten it" and work["brief"]["mode"] == "voice"
    assert upload(client, cid, 0).status_code == 409
    new = upload(client, cid, 1, "<p>New</p>").json()
    assert new["revision"] == 2
    assert (
        client.post(path + "/publish", headers=owner, json={"revision": 1}).status_code
        == 409
    )
    assert load(client, new["preview_url"]).json()["html"] == "<p>New</p>"


def test_separate_roles(client, order):
    cid, owner = order
    other = client.post("/v1/cards", json=BRIEF).json()
    assert client.get("/v1/cards/" + other["id"], headers=owner).status_code == 404
    assert client.get("/v1/cards/" + cid).status_code == 404
    assert client.get("/v1/operator/cards", headers=owner).status_code == 403
    assert client.get("/v1/operator/cards/" + cid, headers=owner).status_code == 403
    assert client.get("/v1/cards/" + cid, headers=ADMIN).status_code == 404
    assert client.delete("/v1/cards/" + cid).status_code == 404


def test_expiry(client, order, monkeypatch):
    cid, owner = order
    upload(client, cid)
    path = "/v1/cards/" + cid
    url = client.post(path + "/publish", headers=owner, json={"revision": 1}).json()[
        "share_url"
    ]
    future = app.now() + app.LIFETIME + 1
    monkeypatch.setattr(app, "now", lambda: future)
    assert load(client, url).status_code == 404
    assert client.get(path, headers=owner).status_code == 404
    client.post("/v1/cards", json=BRIEF)
    assert client.post("/v1/operator/purge", headers=ADMIN).json() == {"deleted": 1}
    assert len(client.get("/v1/operator/cards", headers=ADMIN).json()) == 1


def test_invalid_brief(client):
    r = client.post(
        "/v1/cards", json={**BRIEF, "recipient": "   ", "audio": "private recording"}
    )
    assert r.status_code == 422 and "private recording" not in r.text
