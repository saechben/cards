# Private Cloudflare pilot

| Resource | Purpose | Updated by |
| --- | --- | --- |
| Worker `dearly-cards` and static assets | UI, API and engine | Code deployment |
| D1 `dearly-orders` | Orders, access tokens and generation counters | SQL migrations and Worker |
| Private R2 `dearly-samples` | Gallery catalog, artwork and films under `v1/` | Separate operator upload |
| Private R2 `dearly-private-cards` | Completed card data including user photos under `cards/` | Worker checkout and deletion |

Keep both buckets private with no public domain. The sample handler only serves known gallery and homepage filenames. The uploader targets only the sample bucket. A code deployment never needs a local copy of either bucket.

## Provision once

Run commands in `app/` after `npm ci`. Authenticate with Wrangler, select the intended account, and create only resources that do not already exist. Enable R2 on the account before creating buckets.

```sh
npx wrangler d1 create dearly-orders --location weur
npx wrangler r2 bucket create dearly-samples --location weur
npx wrangler r2 bucket create dearly-private-cards --location weur
```

Set `CLOUDFLARE_D1_ID` in your shell to the resulting database UUID and `CLOUDFLARE_ACCOUNT_ID` to the account ID. The deploy script generates an ignored Wrangler configuration, applies outstanding migrations and publishes the Worker. Use `npm run deploy` for a manual release. Use `npm run check` for offline tests and a dry run. The dry run may use a placeholder database ID.

For a first deployment while both buckets are still pending, run `node scripts/configure.mjs --without-storage`, then `npx wrangler d1 migrations apply DB --remote` and `npx wrangler deploy`. This disables checkout and gallery access. Only use this for initial setup. Once storage is ready, run the standard deployment to bind both buckets.

## Update the gallery independently

Set `DEARLY_SAMPLE_DIR` to the absolute path of a directory outside Git. Its default is `../../dearly-samples` relative to `app/`. Keep a private backup. The directory includes the version folder.

- `v1/media/` contains the fan WebP and birthday, travel and Christmas covers in JPG, WebP and MP4 formats. Use lowercase filenames.
- `v1/gallery/stories.json` contains an array of stories. Each has a lowercase slug as its id, a style slot from 0 to 3, label, title, occasion, tone, deck, extra, seven text entries, seven durations and four captions.
- `v1/gallery/<id>/` contains `0.webp` through `6.webp`, `photo0.webp` through `photo3.webp` and `watch.mp4`.

Run `npm run samples:check` locally. Review the content for publication rights and personal data. Run `npm run samples:upload` to replace the listed objects on Cloudflare. It uploads media first and the catalog last. It leaves unlisted objects alone. Updating in place is not atomic. For an incompatible replacement, upload under a new version by changing `sampleVersion` locally before deploying the matching code. Keep the prior prefix available for rollback.

## GitHub Actions

Pull requests run the app tests, dry run and Python pilot tests. A successful push to main or manual run on main also deploys when these repository settings exist.

- Variables `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_D1_ID`
- Actions secret `CLOUDFLARE_API_TOKEN` scoped to the target account for Workers deployment and D1 migrations

Use a dedicated deployment token. Keep Wrangler login credentials on the operator's device. The separate sample upload uses operator access to R2. Never supply model or payment keys to the frontend.

## Access and launch limits

The default configuration disables workers.dev and preview URLs. The Worker verifies the Cloudflare Access assertion before serving any asset or API response. Missing identity configuration fails closed. To enable an owner preview, configure a Cloudflare Access self-hosted application for the intended hostname with an owner-only allow policy. Set Worker secrets `ACCESS_TEAM` (the full team origin without a trailing slash), `ACCESS_AUD` (application audience) and `OWNER_EMAIL`. Attach the matching route and verify signed-in and anonymous access separately.

The loopback-only dev server bypasses Access and uses an in-memory database. Never expose it via a public tunnel. Until a separate public recipient route and Stripe webhook are deliberately enabled, links are restricted to the owner and live payments should stay off. Hosted AI also requires a provider credential. Deployment does not migrate any prior drafts or orders.
