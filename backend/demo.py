"""Publish a small fictional fixture to the local development API."""

import json
import os
from urllib.request import Request, urlopen

FIXTURE = """<!doctype html>
<html lang="en"><title>Card test</title>
<style>body{margin:0 auto;padding:10vh 1em;text-align:center;color:#152a49;
font:20px/1.5 system-ui;background:#fff8df}button{padding:1em;border:0;
border-radius:1em;background:#152a49;color:white;font:inherit}</style>
<h1>Happy birthday, Mara!</h1>
<button onclick="this.hidden=true;document.querySelector('p').hidden=false">
Take the shortcut</button><p hidden>4 km later… breakfast is on me! — Luca</p></html>"""


def call(path, body, token=None, method="POST"):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = Request(
        "http://127.0.0.1:8000/v1/" + path,
        data=json.dumps(body).encode(),
        method=method,
        headers=headers,
    )
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def demo():
    operator = os.environ["OPERATOR_TOKEN"]
    order = call(
        "cards", {"recipient": "Mara", "story": "The 4 km detour", "sign_off": "Luca"}
    )
    path = "cards/" + order["id"]
    call(
        "operator/" + path + "/preview",
        {"revision": 0, "html": FIXTURE},
        operator,
        "PUT",
    )
    result = call(path + "/publish", {"revision": 1}, order["owner_token"])
    print(result["share_url"], flush=True)
    return path, order["owner_token"]


if __name__ == "__main__":
    demo()
