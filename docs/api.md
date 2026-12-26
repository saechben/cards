# UI handoff

The sender app can live in `frontend/`. Proxy the sender API through its server. The backend serves the recipient page directly. Do not mount a frontend route over `/c`. Locally, run the API at http://127.0.0.1:8000 and inspect /docs or /openapi.json. JSON requests use Content-Type application/json.

## Submit a confirmed interview

POST /v1/cards once the sender has checked the summary. Only recipient, story and sign_off are required. The optional mode is voice, text or direct. This API accepts text from a completed interview. It does not record, transcribe or conduct one.

```json
{
  "recipient": "Mara",
  "story": "Our shortcut added 4 km to the walk to the bakery.",
  "sign_off": "Luca",
  "tone": "Dry humour",
  "gift": "Breakfast is on me",
  "avoid": "Do not specify a date",
  "language": "en",
  "mode": "voice"
}
```

A 201 response includes these fields with fresh values.

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "state": "submitted",
  "revision": 0,
  "expires_at": "2027-01-25T10:00:00Z",
  "preview_url": null,
  "share_url": null,
  "owner_token": "<returned only once>"
}
```

Keep the ID and owner token in the sender app's private server session, with an HttpOnly session cookie for the browser. The sender API takes `Authorization: Bearer <owner_token>`. There is no account recovery or email notification in this build. Never send this token to the recipient, a URL, analytics or a log.

## Sender actions

| Method and path | Body | UI behaviour |
| --- | --- | --- |
| GET /v1/cards/{id} | None | Refresh status. Poll slowly only while waiting and visible. |
| POST /v1/cards/{id}/changes | {"revision":1,"note":"Shorten the ending"} | Invalidate the preview and wait for an updated one. |
| POST /v1/cards/{id}/publish | {"revision":1} | Approve the reviewed revision. Show the returned share_url and expiry. |
| POST /v1/cards/{id}/revoke | {"revision":1} | Stop future loads. Publishing again creates a fresh link. |
| DELETE /v1/cards/{id} | None | Remove the card and brief, then forget the session entry. Returns 204. |

Each operation except deletion returns the status fields above without owner_token. Always send the revision the user actually saw. A 409 means refresh and ask for fresh approval. A 404 means unavailable. A 422 indicates invalid fields.

- **submitted / changes_requested** — Show a waiting state. The operator creates the next revision manually.
- **preview** — Open preview_url in a new tab with noopener and noreferrer. Return to the sender app for feedback or approval. The previous preview is invalidated on replacement or publication.
- **published** — Offer native sharing and a copy-link fallback. Pass the entire share_url unchanged, including the fragment after #. Explain that anyone with this link can forward it. Never show a share button for a preview.
- **revoked** — Allow a fresh link for the same approved artwork or deletion. A new creative direction needs another order.

## Card renderer

Provide one reviewed self-contained HTML document of up to 2 million characters, including inline styles, scripts and embedded assets. The recipient page fills the viewport with a sandboxed iframe. Use touch and keyboard controls. Support reduced motion. Bundle dependencies locally into the file and embed images as data URLs. Avoid external services, remote fonts, workers, navigation, storage, forms and parent access. No tracking code. Use explicit interaction before sound. Keep source free of private instructions.

Only the generic shell loads at GET /c. The browser reads the fragment and POSTs the key to /v1/open to fetch the HTML. A chat service fetching the base URL gets a generic title. Anyone holding the full URL can read the card. Test fragment preservation and link previews in the target messenger before release.
