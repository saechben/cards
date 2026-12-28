# Dearly

Make a digital card from photos and a story. Start with a template or a blank card, write it yourself or use a guided interview, then preview and export it. The production goal is a single link anyone can open. The Cloudflare build is a private pilot.

## Run locally

Use Node 24. From the repository root, run the following commands.

```sh
cd app
npm ci
npm run check
npm run dev
```

Open [the local app](http://127.0.0.1:8350). Local orders live in memory. The editor works with your own material without a gallery download. For the gallery, set `DEARLY_SAMPLE_DIR` to a separate directory containing the versioned sample pack.

## Project map

- [Web app](app/public/) and [Worker](app/worker/) run together on Cloudflare. The Worker handles interviews, generation, checkout and card retrieval.
- [Card guidelines](docs/card-guidelines.md) set out the creative direction and review checklist for cards.
- [Card engine](app/ENGINE.md) covers the built-in layout, the guided interview, hosted model options and evaluation.
- [Storage and deployment](docs/deployment.md) covers the separate gallery and customer stores, database migrations, CI and access controls.
- [Python pilot](backend/README.md) is the independent manual review service. Its [API](docs/api.md) is separate from the Worker.
- [Original product requirements](docs/requirements.md) describe the first pilot.

This repository is public. Keep sample packs, user photos, real cards, interview transcripts, credentials and participant logs outside the checkout.
