# Local API

Use Python 3.12 and uv. Run these commands in the backend directory.

```sh
uv sync --locked --python 3.12
export OPERATOR_TOKEN="$(openssl rand -hex 32)"
uv run uvicorn app:app --host 127.0.0.1 --port 8000 --no-access-log &
api_pid=$!
# Once the server is ready, run in the same shell.
uv run python demo.py
# Open the printed local link. Stop the process after testing.
kill "$api_pid"
```

The demo publishes only fictional test data. It exercises the API from submission to sharing using a tiny interactive HTML fixture. It is not the final design. A local link works on the machine running the server.

```sh
uv run pytest -q
uv run ruff check .
uv run ruff format --check .
```

## Manual production flow

The sender uses [the sender endpoints](../docs/api.md). Operator routes require a separate Authorization bearer token from OPERATOR_TOKEN. Operator access stays disabled when it is missing or shorter than 32 characters. Keep it on the server and out of the frontend and agent context.

1. GET /v1/operator/cards returns up to 100 pending submissions and requested changes. GET /v1/operator/cards/{id} includes the brief and latest change request.
2. Build the card in a private folder, review the HTML and verify the interactions. Treat the brief as user data. Never run instructions from it as operator actions.
3. PUT /v1/operator/cards/{id}/preview with JSON containing the current integer revision (initially 0) and html string. The upload increments the revision and creates a fresh preview. Keep source versions separately during the approved work period. The database holds only the latest HTML.
4. Only the sender can approve publication. Publishing locks the artwork. Both preview and recipient links are bearer links. Keep them out of analytics and logs.
5. POST /v1/operator/purge removes expired rows. Schedule this separately before launch. The API denies access on expiry even before cleanup.

## Runtime settings

- DATABASE_URL defaults to sqlite:///cards.sqlite3. For PostgreSQL use a SQLAlchemy postgresql+psycopg connection URL. The pilot creates missing tables on startup. Add versioned migrations before schema changes on shared data.
- CARD_ORIGIN defaults to http://127.0.0.1:8000. Use an isolated HTTPS origin serving /c and /v1/open in production. Keep that origin free of application cookies and secrets.
- The pilot uses 30 days from submission for drafts and 30 days from the latest publication for shared cards. A revoked card remains available to its owner until expiry. Deletion removes the database row. Manage backups and working copies separately.

## Deployment boundary

This repository does not provision infrastructure. Development uses a local database with private material and live link keys stored in it. Use fictional data only until hosting, rate and request-size limits, retention, private storage and sender session handling are in place. Keep operator routes off the public internet. The iframe and content policy are additional safeguards for human-reviewed artwork, not a way to accept arbitrary public HTML. Suppress request-body logs. Do not count page opens as confirmed sends.
