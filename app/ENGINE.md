# Dearly studio

Start with up to 12 photos or skip them. Choose Talk or Write, then start the interview. The assistant asks first. Both modes share the same transcript. End with the button or a spoken or typed closing phrase. The agent can finish earlier if it has enough information. At most five answers are requested. Preview, ask for up to three changes, then check out.

## Reference data

[The offline extractor](scripts/reference-data.mjs) reads the embedded collection JSON in the private example exports. Run it from the app directory with the two HTML paths as arguments. It never executes the HTML. Only [aggregate measurements](worker/reference-data.json) enter Git. The original HTML, artwork, personal messages and photos stay outside the repository. No model training takes place.

[The studio](worker/studio.js) sends the measurements and conversation to GPT-6.3 Astra with high reasoning. Voice and text share one writing path. The model receives question and answer pairs as background, with revision instructions in a separate field. It writes in the sender’s voice to the recipient. The server checks for copied answers, sentences and long word sequences in the generated fields, with one repair attempt shared with structural checks. This catches literal overlap, not every possible disclosure. The transcript stays out of the card, checkout payload and download. Hidden notes and gifts remain separate, intentional text.

The model returns a follow-up question or postcard content, numbered prints, captions, a palette, lettering and motion. The application assembles those fields into a cover, letter, optional albums and optional ending. Every supplied photo must occur once. The sample lengths describe the source cards. A short note need not fill an album. The old layout prompt and gallery writing cues do not run in this flow.

The same [reader](public/make/card.js) handles preview, delivery and standalone HTML. Opening the envelope and revealing a note cost no page or model call. Check the flip in both directions, slide through the prints, open a photo and replay on a phone and desktop. Reduced motion skips the animated turns.

## Local and hosted operation

Run `npm run dev` for the local layout preview. The offline interview uses simple English and German rules for questions, style and cover selection. Without a writer, the app only previews the layout with placeholder text. The interview stays in the browser draft. After connecting the writer, select **Check connection**, then **Write my card** to compose from that interview with all three changes available. Checkout is available after composition. Accounts, counters and orders live in memory locally and reset on restart. The browser saves its draft separately.

On macOS you can also open `Start-Dearly.command` in Finder. Leave its terminal open while using the app. If a browser tab outlives the server, restart it and reload the tab to resume the draft.

### Live voice

To enable API billing locally, set `OPENAI_API_KEY` in the server environment and run `npm run dev -- --live`, or put `OPENAI_API_KEY=...` in the ignored `app/.dev.vars` file and restart `npm run dev`. Keep that file private. The Talk option says “Live conversation” when enabled. The Worker exchanges an SDP offer for an answer through [OpenAI Realtime](https://developers.openai.com/api/docs/guides/realtime-webrtc). It keeps the key server-side. The browser streams microphone audio directly to OpenAI and receives spoken answers over WebRTC. Prior interview turns and the number of photos go to the interviewer. The browser pairs transcripts in speaking order and hands the conversation to Astra once at the end. Photos are only eligible at card creation or revision with separate consent. The client closes voice after five minutes, on navigation, or when the tab is hidden. The client timeout is not a provider spending cap.

### Offline voice

The faster offline path needs FFmpeg, Python and the following [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/releases) models in the ignored `app/.openai` directory. From `app/` run these commands to set up the optional offline preview. The last step renders a small fixed set of interview questions in English and German without any user data.

```sh
python3 -m venv .openai/runtime
.openai/runtime/bin/python -m pip install sherpa-onnx==1.12.40 numpy
for model in asr-models/sherpa-onnx-whisper-base tts-models/kokoro-int8-multi-lang-v1_1 tts-models/vits-piper-de_DE-thorsten-high
do
  curl -fL "https://github.com/k2-fsa/sherpa-onnx/releases/download/$model.tar.bz2" -o .openai/model.tar.bz2 &&
  tar -xjf .openai/model.tar.bz2 -C .openai &&
  rm .openai/model.tar.bz2 || exit 1
done
.openai/runtime/bin/python scripts/prepare-voice.py
```

If only the original Python openai-whisper base model is installed at `.openai/base.pt`, the dev server uses that instead. Set `DEARLY_WHISPER_PYTHON` to its Python interpreter if different from the Apple Silicon Homebrew default. Without installed local speech models or API access, voice depends on browser speech support.

The Cloudflare Worker uses its own secret. Deploying code does not configure a public route. See [deployment](../docs/deployment.md). Use `DEARLY_CREATIVE_MODEL` for a different compatible model only after comparing real results. An explicitly configured Anthropic provider uses `DEARLY_MODEL` and text only.

## Privacy and limits

- The model sees the sender’s messages and photo dimensions. If the sender opts in, OpenAI also receives JPEG previews up to 320 pixels on the longest side. The original files stay local during generation. The dedicated hidden note and gift stay outside model requests. Anything typed into the conversation goes to the configured provider.
- Live voice uses OpenAI’s Marin voice and semantic turn detection. The Worker permits three connection attempts per draft. Realtime audio and input transcription are separately metered by OpenAI. Offline voice notes and spoken edits have a 90-second limit per answer. Dearly does not store user audio. Spoken edits require review before sending.
- A draft gets one successful creation and up to three successful changes. A question, failed response or one structural retry does not consume an extra change. Separate limits cap provider calls at ten design attempts and ten recorded clip transcriptions per draft, with a combined daily limit of 50 calls including voice connection attempts per owner shared with the legacy API.
- Checkout uploads the approved snapshot and photos to the private store. Hosted access is restricted to the owner during the pilot. Share the downloaded HTML for offline reading.

Run `npm run check` to test with mock provider responses and bundle the Worker. The earlier assist API remains for compatibility and the separate Python pilot has its own tests. Neither drives the new creator.
