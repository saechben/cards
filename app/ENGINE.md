# Dearly studio

Start with up to 12 photos or skip them. Choose Talk or Write, then start the interview. The assistant asks first. Both modes share the same transcript. End with the button or a spoken or typed closing phrase. The agent can finish earlier if it has enough information. At most five answers are requested. Preview, ask for up to three changes, then check out.

## Reference data

[The offline extractor](scripts/reference-data.mjs) reads the embedded collection JSON in the private example exports. Run it from the app directory with the two HTML paths as arguments. It never executes the HTML. Only [aggregate measurements](worker/reference-data.json) enter Git. The original HTML, artwork, personal messages and photos stay outside the repository. No model training takes place.

[The studio](worker/studio.js) sends the measurements and conversation to GPT-6.3 Astra with high reasoning. The model returns a follow-up question or postcard content, numbered prints, captions, a palette, lettering and motion. The application assembles those fields into a cover, letter, optional albums and optional ending. Every supplied photo must occur once. The sample lengths describe the source cards. A short note need not fill an album. The old layout prompt and gallery writing cues do not run in this flow.

The same [reader](public/make/card.js) handles preview, delivery and standalone HTML. Opening the envelope and revealing a note cost no page or model call. Check the flip in both directions, slide through the prints, open a photo and replay on a phone and desktop. Reduced motion skips the animated turns.

## Local and hosted operation

Run `npm run dev` for the local layout preview. The offline interview uses simple English and German rules for questions, style and cover selection. The local proof uses the sender’s words and groups photos by the measured album size. A local change replaces the note. Accounts, counters and orders live in memory locally and reset on restart. The browser saves its draft separately.

For local transcription install FFmpeg and the openai-whisper Python package. Set `DEARLY_WHISPER_PYTHON` to that interpreter if it differs from the Homebrew Apple Silicon default. Load the base model once from the app directory before starting the server. Weights stay in the ignored `.openai` directory.

```sh
"${DEARLY_WHISPER_PYTHON:-/opt/homebrew/opt/openai-whisper/libexec/bin/python}" -c 'import whisper; whisper.load_model("base", device="cpu", download_root=".openai")'
```

Run `npm run dev -- --live` with `OPENAI_API_KEY` in the server environment to use paid generation locally. The Cloudflare Worker uses its own secret. Deploying code does not configure a public route. See [deployment](../docs/deployment.md). Use `DEARLY_CREATIVE_MODEL` for a different compatible model only after comparing real results. An explicitly configured Anthropic provider uses `DEARLY_MODEL` and text only.

## Privacy and limits

- The model sees the sender’s messages and photo dimensions. If the sender opts in, OpenAI also receives JPEG previews up to 320 pixels on the longest side. The original files stay local during generation. The dedicated hidden note and gift stay outside model requests. Anything typed into the conversation goes to the configured provider.
- Talk speaks the question via browser speech synthesis and then listens for up to 90 seconds per answer. Pause or tap the orb to submit. OpenAI transcribes in live mode, local Whisper in the configured offline preview. Browser recognition is a fallback when neither is configured. Dearly does not save clips. Spoken edits on the preview screen still require review before sending.
- A draft gets one successful creation and up to three successful changes. A question, failed response or one structural retry does not consume an extra change. Separate limits cap provider calls at ten design attempts and ten transcriptions per draft, with a combined daily limit of 50 calls per owner shared with the legacy API.
- Checkout uploads the approved snapshot and photos to the private store. Hosted access is restricted to the owner during the pilot. Share the downloaded HTML for offline reading.

Run `npm run check` to test with mock provider responses and bundle the Worker. The earlier assist API remains for compatibility and the separate Python pilot has its own tests. Neither drives the new creator.
