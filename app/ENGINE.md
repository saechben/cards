# Dearly card engine

The deployed creator calls the Worker at `POST /api/assist` after the interview. The separate Python pilot remains a manual review workflow. A single generation request returns an editable card plan. The reader builds the interactive preview, recipient page and standalone HTML from the same data. The model never supplies executable code.

Read the [card guidelines](../docs/card-guidelines.md) before designing or reviewing a card. They describe the creative goal and go beyond what the current schema can check.

## How to try it

Select AI assisted and finish the interview. Review the story, choose automatic length or 2–14 total pages and pick a tone when hosted writing is available. The built-in option arranges the sender’s own words without calling a model. If the chosen count exceeds the material, remaining pages need manual editing before checkout.

Without a provider key, the creator offers Guided and Manual modes. Guided arranges the sender’s own words. With hosted generation, customers stay in Dearly throughout. No personal AI account, provider key or pasted model response is required.

The browser provides interview answers, photo descriptions and selections. The Worker builds the brief, resolves sample guidance, calls the provider and validates the draft. The server sees the separate reveal text but excludes it from the request to the model. Raw photos and the signature also stay out of that request.

## Hosted generation

Configure one provider using the hosted environment. Keep keys out of Git and browser code.

| DEARLY_PROVIDER | Secret name | Default model |
| --- | --- | --- |
| openai (default) | OPENAI_API_KEY | gpt-6-luna |
| anthropic | ANTHROPIC_API_KEY | claude-haiku-5-5 |

DEARLY_MODEL optionally overrides the selected provider’s model. Select a model with structured outputs. The hosted button appears once the selected key exists. A configured key does not guarantee model access. The local browser preview runs with an in-memory database and no keys.

Questions are built into the UI. A proposal is a separate optional call. The service caps proposals at three and generation attempts at four per draft. The daily AI limit is 50 attempts per signed-in owner. Requests that fail after reservation still count. There are no automatic retries or provider switches. Review the names, wording and commitments before sending. Schema validation cannot verify personal facts.

## Comparison

Run `node --test` for offline regression tests. Run `node compare.mjs` to check the four fictional briefs with the built-in layout. For a paid trial, set the chosen provider and credential securely in the shell environment, then run `node compare.mjs --live`. Each live run attempts four requests outside the hosted counters. Use the same cases for each provider. Compare the returned pages without showing the model name to the reviewer.

Score factual errors and invented promises first. Then record whether a specific memory shapes the interaction, whether the sender would send the result unchanged, and how many edits it needs. Compare cost per accepted card, including failed generations. The script estimates standard text token charges on returned usage for the two default models at USD 0.10 input and 0.50 output per million tokens as of 28 December 2026. Other models require their own rates. Provider invoices are authoritative. See [OpenAI pricing](https://developers.openai.com/api/docs/pricing) and [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing).

## Sample guidance

At the writing step, the hosted writer uses the same validated interview and optional guidance from the private sample catalog. The Worker reads one small JSON object from the sample bucket. A chosen template takes precedence. Otherwise a simple English or German occasion match with tone as a tie-breaker selects a reference. An unambiguous tone match can also guide pacing. The sender's requested length and tone take priority.

Only predefined writing cues derived from the match and the sample's pacing enter the prompt. Gallery text, titles, images, films and customer orders stay out. If the catalog is unavailable or invalid, generation continues using the interview alone. Arranging the sender’s words needs no reference or model request.

The OpenAI provider uses the Responses API from the Worker. Set OPENAI_API_KEY as a Worker secret for the intended API project. The Cloudflare deployment credential stays in GitHub Actions and serves a separate purpose. One draft takes one model request. Separate concept proposals have their own cost.
