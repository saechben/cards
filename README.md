# Dear Memori

Choose photos, tell the story by text or voice and open the resulting postcard. Ask for up to three changes before checkout. The default deployment is private. The [launch checklist](docs/deployment.md#customer-launch) covers Google sign-in, Stripe Checkout, customer order history and recipient links.

## Run locally

Use Node 24. From the repository root, run the following commands.

```sh
cd app
npm ci
npm run check
npm run dev
```

Open [the local app](http://127.0.0.1:8350). Local orders live in memory. An authenticated Cloudflare developer can use `npm run dev:cloud` instead of `npm run dev` to connect the local studio to the private Worker without downloading its key. Interviews require an API connection. Without one you can still preview the layout and recover saved drafts. See the studio instructions for live generation. For the gallery, set `DEARLY_SAMPLE_DIR` to a separate directory containing the versioned sample pack.

## Project map

- [Web app](app/public/) and [Worker](app/worker/) run together on Cloudflare. The Worker handles interviews, generation, checkout and card retrieval.
- [Reference measurements](app/worker/reference-data.json) describe the two supplied card formats without their private contents.
- [Card engine](app/ENGINE.md) covers the built-in layout, the voice and text interview, hosted model options and evaluation.
- [Storage and deployment](docs/deployment.md) covers the separate gallery and customer stores, database migrations, CI and access controls.
- [Python pilot](backend/README.md) is the independent manual review service. Its [API](docs/api.md) is separate from the Worker.
- [Original product requirements](docs/requirements.md) describe the first pilot.

This repository is public. Keep sample packs, user photos, real cards, interview transcripts, credentials and participant logs outside the checkout.
