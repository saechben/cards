# Dearly card engine

The creator uses one model for writing and visual composition. In **AI assisted**, the creator asks the Worker for a design after the interview. The legacy writing API, manual editor and local arrangement remain available. The separate Python pilot still uses manual review.

## Creative design and revision

1. The Worker assembles the confirmed interview, style preferences, numbered photo descriptions and optional pacing cues from the private gallery. It withholds image bytes, separate gifts, Easter eggs and sign-off from the provider. The model sees the photo descriptions and width-to-height ratios. Ask the sender about the important shot.
2. The `design` request asks the model to weigh different concepts and check its work. It returns an editable design for each page, with its own typography, layout, optional vector drawing, transition and reveal. Pages can use the same style or change composition. A selected palette overrides the suggestion. Length can vary from 2 to 14 pages with up to 12 photos.
3. [The Worker](worker/creative.js) checks the page count, exact supplied closing, slots, photo coverage, allowed effects and layout syntax. A failed validation can spend one extra attempt on a correction using the same model. Transport and provider failures stop immediately. A valid plan still needs a human judgement about language, aesthetics and factual accuracy.
4. [The parser](public/make/layout.js) accepts nested divs, selected inline CSS, editable placeholders and SVG path data. [The reader](public/make/card.js) constructs elements and supplies interaction code. Check the recipient view and the downloaded HTML against the same snapshot. The model cannot supply scripts, external resources or event handlers.
5. The editor offers **Revise this page with AI**. The `revise` request sends the original brief, selected sheet, change request and three measurements from the current preview for overflow, small text and excessive height. No screenshot is transmitted. The response can update only that page’s design and copy. Its photos and the other pages stay in place. The sender reviews the result.

The default OpenAI creative model is [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra) with high reasoning effort. Set `DEARLY_CREATIVE_MODEL` to change it to another OpenAI model supporting high effort and structured output. If Anthropic is selected, the existing Anthropic model is used. This applies to proposals, full designs, corrections and page revisions. There is no automatic downgrade. The table below lists the base models for classic writing and follow-up questions.

## Postcard review

New AI designs carry `stationery: "postcard-v1"`. The same reader draws the envelope, warm paper, postmark, optional note behind the stamp and mounted prints in preview, delivery and the standalone file. Opening the envelope costs no extra page or AI request. Editing jumps directly to the chosen page. Earlier deliveries keep their original reader styling.

Use two private references for review. The minimal version has a landscape cover and a handwritten reverse. The longer version uses photos and an optional surprise to tell a story. Keep source HTML, photos and personal text out of Git and out of model requests. The prompt describes the design principles. Artwork comes from the sender’s photos, the reader and optional vector line work. There is no image generation step.

Before trying a cheaper model, run the same consented briefs with both models. Include a short note without photos, a portrait, a multi-photo trip, a dry joke and a serious occasion. Check German and English, mobile and desktop, and the downloaded file. Check for invented details, lost photos, clipping, unwanted promises, and changes to the sender’s closing. Ask whether the sender would send the result unchanged. Compare approval rate, edits and total cost per approved card including retries. Keep Astra until a cheaper option matches quality on the same briefs.

Read the [card guidelines](../docs/card-guidelines.md) and [design references](../docs/inspiration.md) before reviewing. The reference links are for people. No external pages or meme files are fetched at generation time.

## How to try it

For a local test with your own API project, run `npm run dev -- --live` with `OPENAI_API_KEY` supplied through the environment. This uses paid requests and local counters that reset at restart. The default `npm run dev` keeps AI calls off. Neither command reads the deployed Worker secret.

Select AI assisted and finish the interview. Review the story, choose automatic length or 2–14 total pages and pick a tone when hosted writing is available. The built-in option arranges the sender’s own words without calling a model. If the chosen count exceeds the material, remaining pages need manual editing before checkout.

Without a provider key, the creator offers Guided and Manual modes. Guided arranges the sender’s own words. With hosted generation, customers stay in Dearly throughout. No personal AI account, provider key or pasted model response is required.

The browser provides interview answers, photo descriptions and selections. The Worker builds the brief, resolves sample guidance, calls the provider and validates the draft. The server sees the separate reveal text but excludes it from the request to the model. Raw photos and the signature also stay out of that request.

## Hosted generation

Configure one provider in the hosted environment. Keep keys out of Git and browser code.

| DEARLY_PROVIDER | Secret name | Default model |
| --- | --- | --- |
| openai (default) | OPENAI_API_KEY | gpt-6-luna |
| anthropic | ANTHROPIC_API_KEY | claude-haiku-5-5 |

`DEARLY_MODEL` optionally overrides the base model. The OpenAI creative path uses its own setting above. Select a model with structured outputs. The hosted button appears once the selected key exists. A configured key does not guarantee model access. The local browser preview runs with an in-memory database and no keys.

Questions are built into the UI. A proposal is a separate optional call. The service caps proposals at three and generation attempts at four per draft. The daily AI limit is 50 attempts per signed-in owner. Requests that fail after reservation still count. Design, revision and classic writing share the four-attempt budget. A correction also consumes a daily attempt. There are no provider switches. Review the names, wording and commitments before sending. Schema validation cannot verify personal facts.

## Comparison

Run `node --test` for offline regression tests with simulated provider responses. The comparison script benchmarks the classic writer only. Run `node compare.mjs` to check the four fictional briefs with the built-in layout. For a paid trial, set the chosen provider and credential securely in the shell environment, then run `node compare.mjs --live`. Each live run attempts four requests outside the hosted counters. Use the same cases for each provider. Compare the returned pages without showing the model name to the reviewer.

Score factual errors and invented promises first. Then record whether a specific memory shapes the interaction, whether the sender would send the result unchanged, and how many edits it needs. Compare cost per accepted card, including failed generations. The script estimates standard text token charges on returned usage for the two default models at USD 0.10 input and 0.50 output per million tokens as of 28 December 2026. Other models require their own rates. Provider invoices are authoritative. See [OpenAI pricing](https://developers.openai.com/api/docs/pricing) and [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing).

## Sample guidance

At the writing step, the hosted writer uses the same validated interview and optional guidance from the private sample catalog. The Worker reads one small JSON object from the sample bucket. A chosen template takes precedence. Otherwise a simple English or German occasion match with tone as a tie-breaker selects a reference. An unambiguous tone match can also guide pacing. The sender's requested length and tone take priority.

Only predefined writing cues derived from the match and the sample's pacing enter the prompt. Gallery text, titles, images, films and customer orders stay out. If the catalog is unavailable or invalid, generation continues using the interview alone. Arranging the sender’s words needs no reference or model request.

The OpenAI provider uses the Responses API from the Worker. Set OPENAI_API_KEY as a Worker secret for the intended API project. The Cloudflare deployment credential stays in GitHub Actions and serves a separate purpose. A design normally takes one model request. Corrections, revisions and proposals each consume an additional request.
