# Dearly studio

Start with up to 12 photos or skip them. Write a message or record a voice note, review the transcript, then send it. A complete message goes straight to the card. The agent can ask one short question if it lacks essential context. Preview, ask for up to three changes, then check out.

## Reference data

[The offline extractor](scripts/reference-data.mjs) reads the embedded collection JSON in the private example exports. Run it from the app directory with the two HTML paths as arguments. It never executes the HTML. Only [aggregate measurements](worker/reference-data.json) enter Git. The original HTML, artwork, personal messages and photos stay outside the repository. No model training takes place.

[The studio](worker/studio.js) sends the measurements and conversation to GPT-6.3 Astra with high reasoning. The model returns postcard content, numbered prints and captions. The application assembles those fields into a cover, handwritten reverse, optional albums and optional ending. Every supplied photo must occur once. The sample lengths describe the source cards. A short note need not fill an album. The old layout prompt and gallery writing cues do not run in this flow.

The same [reader](public/make/card.js) handles preview, delivery and standalone HTML. Opening the envelope and revealing a note cost no page or model call. Check the flip in both directions, slide through the prints, open a photo and replay on a phone and desktop. Reduced motion skips the animated turns.

## Local and hosted operation

Run `npm run dev` for the local layout preview. It places your text verbatim on the reverse, uses the first photo on the cover and groups the rest by the measured album size. A local change replaces the note. There is no simulated agent. Accounts, counters and orders live in memory locally and reset on restart. The browser saves its draft separately.

Run `npm run dev -- --live` with `OPENAI_API_KEY` in the server environment to use paid generation locally. The Cloudflare Worker uses its own secret. Deploying code does not configure a public route. See [deployment](../docs/deployment.md). Use `DEARLY_CREATIVE_MODEL` for a different compatible model only after comparing real results. An explicitly configured Anthropic provider uses `DEARLY_MODEL` and text only.

## Privacy and limits

- The model sees the sender’s messages and photo dimensions. If the sender opts in, OpenAI also receives JPEG previews up to 320 pixels on the longest side. The original files stay local during generation. The dedicated hidden note and gift stay outside model requests. Anything typed into the conversation goes to the configured provider.
- With OpenAI, Talk records up to 90 seconds and sends the clip for transcription. Other configurations use browser speech recognition when available. Review the transcript before sending it. Dearly does not save audio clips.
- A draft gets one successful creation and up to three successful changes. A question, failed response or one structural retry does not consume an extra change. Separate limits cap provider calls at ten design attempts and ten transcriptions per draft, with a combined daily limit of 50 calls per owner shared with the legacy API.
- Checkout uploads the approved snapshot and photos to the private store. Hosted access is restricted to the owner during the pilot. Share the downloaded HTML for offline reading.

Run `npm run check` to test with mock provider responses and bundle the Worker. The earlier assist API remains for compatibility and the separate Python pilot has its own tests. Neither drives the new creator.
