# Dearly card engine

The deployed creator calls the Worker at `POST /api/assist` after the interview. The separate Python pilot remains a manual review workflow. A single generation request returns an editable card plan. The reader builds the interactive preview, recipient page and standalone HTML from the same data. The model never supplies executable code.

## How to try it

Select AI assisted and finish the interview. Review the story, choose automatic length or 2–14 total pages and pick a tone. The built-in option arranges the sender’s own words without calling a model. If the chosen count exceeds the material, remaining pages need manual editing before checkout.

Without a hosted API key, expand **Use ChatGPT or Claude**. Copy the generated instructions to an existing chat and paste the complete JSON reply into the creator. This shares the copied prompt with the chosen provider. The app supplies photo numbers and optional descriptions. Raw photos, the signature and the separate reveal field stay out of the model request. The server sees the text while assembling the card.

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

At the writing step, both the copyable prompt and hosted writer use the same validated interview and optional guidance from the private sample catalog. The Worker reads one small JSON object from the sample bucket. A chosen template takes precedence. Otherwise a simple English or German occasion match with tone as a tie-breaker selects a reference. An unambiguous tone match can also guide pacing. The sender's requested length and tone take priority.

Only predefined writing cues derived from the match and the sample's pacing enter the prompt. Gallery text, titles, images, films and customer orders stay out. If the catalog is unavailable or invalid, generation continues using the interview alone. Importing a response and arranging pages locally need no reference or model request.

For a pilot without an API key, choose **Write with your own ChatGPT or Claude account**, copy the prompt, open your chat and paste the full response back into the editor. The links open a blank destination with no story in the URL. The hosted option uses a server-side provider key and makes one model request per draft. Any separate concept proposals have their own cost.
