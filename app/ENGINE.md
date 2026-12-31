# Dear Memori studio

Start with up to 12 photos or skip them. Choose Talk or Write, then start the interview. The assistant asks first. Both modes share the same transcript. End with the button or a spoken or typed closing phrase. When the agent has enough information, it proposes the story and design. Check both, make any corrections and confirm before the writer starts. Pauses and requests for time leave the interview open. There is no required question sequence. Starting a new card preserves earlier drafts in IndexedDB until deleted. Preview and ask for up to three changes. Checkout is disabled during the private walkthrough.

## Interview and reusable designs

The homepage switch and `?lang=de` or `?lang=en` set the interface language. The interview starts in that language, then follows the sender. A request to write the card in a different language takes priority. The voice client prepares the connection locally while waiting for microphone permission. It contacts the provider only after permission and quota checks.

A sender can choose a visual reference or leave the design to the interview. The reference goes to the writer as a hint. It supplies no words, required number of pages, or question script. The writer can turn a personal detail into a line drawing and add text-only pages between photos. Private drawings are validated as bounded path coordinates and stay out of the design library.

For classic cards, [template storage](worker/templates.js) projects seven choices into the shared table. These are colour, lettering, motion, motif, cover composition, photo arrangement and page turn. Equal choices share a row with an aggregate use count and last-use timestamp. D1 accepts only fixed values. Neither the row nor the listing links to a sender, draft, private drawing or media file. The signed-in picker combines three built-in examples with up to 24 recently used designs. A failed template write leaves the card usable.

## Freehand cards

The web creator requests `html-v1` for new cards. The [writer](worker/studio.js) receives the interview, ordered photo previews, dimensions and any design preference. It designs the whole object and the way it opens. The response includes an HTML fragment, CSS, optional crops and a short plain reading copy. The `pages` array is a compatibility record for recovery and checkout. It imposes no page count or composition on the HTML. The next edit receives the actual design. Previously saved classic cards keep their original writer.

Design the action around the memory. Think about what the reader notices first, what they do, what changes on the page and why that matters to the recipient. Use ordinary HTML controls, inline SVG and CSS transitions. Test at phone size with actual text, keyboard navigation and reduced motion. A good reveal rewards a curious reader while the message still works on its own.

The [validator](public/make/direct.js) enforces the supported controls, image references, document size and allowed elements. [The reader](public/make/direct-reader.js) inserts the approved photos and local fonts and displays the card inside an empty-sandbox iframe with scripts disabled. The application adds private stamp and gift controls outside this frame. Generated card markup and styles stay out of reusable templates. Preview, recipient links and offline export use the same document builder.

## How to measure improvements

1. Hold out a set of fictional briefs and photos from writer tuning. Include sparse and detailed interviews, a sensitive omission, German and English, an understated occasion and a set of mixed photo shapes. Keep failures in the evaluation. Check the original interviews against every reveal and the plain-text fallback.
2. Run the same briefs and photos through freehand ChatGPT and the production candidate. Record model, build, retries, cost and elapsed time separately. An agent replay tests expressiveness and rendering only. Show both results without labels in randomized order and let each person vote before revealing the source. Keep both and neither as distinct choices. For the two-story local pilot, run `node scripts/field-picks.mjs results/*.json` with one exported scorecard per reviewer. Keep scorecards outside Git.
3. For senders, track the share of explicit ratings that say the first draft is ready to send. Separate edited cards and look at the main reason for each rating. These are different groups of volunteers. Interaction labels are coarse estimates from the markup, not an interpretation of a person's story. Missing labels from older feedback stay unclassified.
4. After migration 0007, run `node scripts/design-report.mjs --remote` for an aggregate-only read, or `node scripts/design-report.mjs --stdin < summary.json` for a local copy. The report never reads comments or card content. There is no automatic training or change to the live writer. Turn a recurring problem into a synthetic regression case. Change one aspect of interview or design guidance, then repeat the blind comparison on fresh, unseen stories. Check first-draft acceptance, omissions, rendering failures, time and spend before rolling out.

## Classic cards and movement

The [writer](worker/studio.js) plans the movement in the same response as the words and photographs. Start with what the sender wants the recipient to feel, then look for a physical detail with a shape or direction. Pick two adjacent pages and imagine what the reader will discover between them. The gesture should still make sense with the occasion and names removed.

**Let the paper turn gently on quiet cards.** When the sender asks for restraint or no embellishments, use `motion: auto` with `action: turn`. Reserve `motion: still` for an explicit request to skip animation. A recipient’s reduced motion setting always takes priority.

1. Choose how the envelope arrives. Use `drop` for a distinct landing, `drift` for a gentler descent, or `none`.
2. With `motion: auto`, choose at most one transition to personalise. The destination `page` is one-based. Page 2 reveals the letter. Later pages can reveal a print, a short story or the closing line. Leave all other turns to the reader. Never add filler to make a transition possible.
3. Give the transition a duration of 650 to 1800 ms. Try a short movement for a quick joke or a longer one for a pause. If a drawing or contour belongs in the story, choose contrasting ink and keep the path clear of faces and the line the recipient is about to read.

### Four examples from the motion study

Homecoming and Thank you use the same photograph. The first sender misses a shared ritual. The second is grateful for a friend’s silence. Use the interview to decide which part of the memory deserves movement. The timings below describe these four cards only.

| Story | Envelope | Transition to the letter | Why it fits |
| --- | --- | --- | --- |
| First date | B · Drift | `carry` · 1720 ms | A tiny gondola climbs at the angle of the photographed cable. The whole date took place in that cabin. |
| Homecoming | B · Drift | `wash` · 1490 ms | The edge of the breaking surf sweeps across the paper, recalling the friends’ early Saturday surf sessions. |
| Birthday | A · Drop | `carry` · 900 ms | A cherry falls from the cake and bounces twice. The letter reveals who caught the cream. |
| Thank you | B · Drift | `turn` · 1500 ms | The photograph rests, then the paper lifts and its shadow shifts as the letter comes into view. The two friends stay undisturbed. |

### Writer controls

| Action | Direction for the writer |
| --- | --- |
| `trace` | Draw a distinctive contour or trajectory, such as a particular kink in a familiar route. |
| `carry` | Draw a small object in `mark` and give it a path with the right weight and direction. |
| `wash` | Let the next page appear from left to right behind a contour taken from the scene. The contour runs down the page from y=0 to y=100. Keep every x between 40 and 120 and every y at least as large as the previous y, including control points. |
| `turn` | Use light and shadow on the paper alone. For a quiet turn, try 1350 to 1650 ms. Set the destination `page`, leave `path` and `mark` empty and set `ink` to `ink`. |
| `none` | Keep the ordinary turn if the gesture would distract, expose private information or depend on an invented detail. Set `page` to 0, `ink` to `ink`, `durationMs` to 1000, and leave the two paths empty. |

The [validator](public/make/choreography.js) bounds the writer’s `choreography`. Use a 160 × 100 frame for the trajectory or contour with the origin at top left. Start with one `M` and follow it with absolute `L`, `Q` or `C` commands. Only `carry` uses `mark`, a 32 × 32 sketch that also allows multiple strokes and `Z`. Use in-bounds integers, explicit commands and at most 480 characters per path. Choose ink from `sea`, `pine`, `rose`, `sun`, `paper` or `ink`. The reader owns the animation. No scripts, markup, remote media or explanation of the sender’s intent belong in these fields.

Keep the gesture on the same story beat during edits, removing it if that beat disappears. A malformed gesture falls back to the ordinary reader without a paid repair. A sender’s fade or still preference overrides the choreography. Respect reduced motion on the recipient’s device. Keep paths and marks out of the reusable design library.

### Give the reader something specific to discover

Decide which detail the recipient would recognise before reading the letter. Plan the cover, the action and what happens on the other side together. A reader counting pylons can send a cabin back down the cable. A second fork sliding into place can tell someone “you stayed” before they read the words. These are examples of how to use a story. A quiet letter may work best with just the turn of the paper.

The writer can supply a `scene` in the same response as the text. Compose a 300 × 200 print with a title rectangle and an optional photo. Build depth from filled shapes behind the photograph, details in front and a single movable object. Keep the title legible at phone width. Use the small type for a detail that belongs to the recipient. Give the object a recognisable silhouette on a 40 × 40 square. The path traces its centre, so check the contact point against the scenery at both ends and halfway along the route. The reader can drag it along the path or tap it to travel again. Reduced motion leaves the object at its destination.

A tab on the letter can reveal an extra line on a paper slip. Let the action on the tab make sense in the story. A recipient who never finds it should still receive the full message. Leave withheld facts out of the slip and every label. The sender’s private image under the stamp remains a separate choice.

[The scene validator](public/make/scene.js) accepts limited geometry, colours and plain text. [The reader](public/make/scene-render.js) owns movement and interaction. A wording edit can return `keep`. Use `classic` for traditional stationery. Older drafts continue to use their existing layouts. No private illustration, label or extra message enters the reusable template catalogue.

To evaluate a change, compare the same story and photos as freehand HTML, a real app generation and a local render with the original wording. Check the revealed details and the visual rhythm on both phone and desktop. Record which examples used a live writer. A local replay can isolate rendering issues but cannot measure generation latency, cost or reliability.

### Optional animated photo study

The browser renders every page turn locally. A future premium experiment could use Kling to bring one photograph to life. For the gondola, try a few seconds of travel up the cable, with the camera fixed. Keep the card, handwriting and stamp in the browser so every word stays legible. Test with synthetic photos first. Before sending a personal photo to a video provider, show the cost and get the sender’s permission for that image. Keep the still photo available if the clip fails, the reader is offline or reduced motion is enabled.

## Reference data

[The offline extractor](scripts/reference-data.mjs) reads the embedded collection JSON in the private example exports. Run it from the app directory with the two HTML paths as arguments. It never executes the HTML. Only [aggregate measurements](worker/reference-data.json) enter Git. The original HTML, artwork, personal messages and photos stay outside the repository. No model training takes place.

[The studio](worker/studio.js) uses GPT-6.3 Astra with `high` reasoning for new HTML cards. [Revision routing](worker/revision.js) evaluates the request on the server without an extra model call. Short, explicit corrections use `low`. Creative wording, ordinary photo adjustments and ambiguous instructions use `medium`. Animation, structural changes and full redesigns use `high`. Older structured cards keep `xhigh` for creation and use `medium` for simple corrections or `high` for other revisions.

For an HTML edit, the writer sees the original design and returns only literal replacements and any new crop rectangles. Every replacement must have one unique, non-overlapping match in the untouched source. The Worker reconstructs and validates the whole card before delivery. A clear request for a redesign goes straight to the full writer. If the compact edit fails validation or the writer signals that a full rewrite is needed, the existing repair allowance permits one high-effort attempt from the original within the same deadline. A repair uses a provider attempt. Only a successful edit consumes one of the sender’s three changes.

The sample measurements stay in the offline layout preview. The writer may draw separate personal details on the cover and letter. These sketches stay out of the reusable design library. Voice and text share one writing path. The model receives question and answer pairs as background, with revision instructions in a separate field. It writes in the sender’s voice to the recipient. The server checks for copied answers, sentences and long word sequences in the generated fields, with one repair attempt shared with structural checks. This catches literal overlap, not every possible disclosure. The transcript stays out of the card, checkout payload and download. Hidden notes and gifts remain separate, intentional text.

The loading screen suggests allowing about six minutes for a new card. During an edit the preview stays open with a timing hint. Small corrections can take seconds, while a redesign may take about five minutes. These are planning estimates. The hint updates at five minutes for edits, six minutes for new cards and eight minutes for both. Reloading uses the saved start time.

For HTML cards, each writing call has up to 420 seconds. The interview handoff, writing and optional validation repair share 480 seconds. The browser allows 510 seconds for delivery. Older structured cards use up to 300 seconds per call and 330 seconds in total. A repair needs at least 30 seconds remaining. After a timeout, the sender can retry the same draft. The timed-out AI attempt counts toward usage, while the card or edit slot is released.

On the hosted site the browser commits the draft, final answer or change request and a random job ID to IndexedDB before starting generation. Reloading resumes the same job with read-only checks. A voice interview resumes paused. The browser acknowledges the result only after saving the updated draft. The server discards the in-memory preview on acknowledgement or at most 30 minutes after completion. Old clients and errors keep the ten-minute maximum. Only a random diagnostic reference links a successful write to its pickup outcome. A runtime restart can end that window early. If retrieval fails, the sender keeps the local draft and decides whether to try again. A new generation consumes a new provider attempt.

The text interviewer uses the Responses API (GPT-6 Luna by default) and chooses wait, reply or finish. With `review: auto`, finish returns a story and design in the same response. The End button requests only the summary with `review: now`. Both calls count against the conversation allowance. If that allowance is exhausted, the sender can review the actual answers locally. Only approval sends the final answers, the confirmed plan and available preview images to the writer. Approved corrections supersede earlier answers, and a later change request supersedes the approved plan. The classic writer returns postcard content, numbered prints, captions, a palette, lettering, motion and optional crop rectangles. The OpenAI writer automatically frames individual photos from small previews. The interviewer receives the photo count and any selected design. Selecting a design during voice sends a silent context update, so the sender can keep speaking. Their explanation takes priority over the sample. When it finishes a conversation with photos, the browser sends previews with the final writing request. The browser crops the full draft copies. Restore any crop before checkout without spending a revision. The delivered snapshot uses only the approved pixels. The application assembles those fields into a cover, letter, optional albums and optional ending. Every supplied photo must occur once. The sample lengths describe the source cards. A short note need not fill an album. The old layout prompt and gallery writing cues do not run in this flow.

The same [reader](public/make/card.js) handles preview, delivery and standalone HTML. Opening the envelope and revealing a note cost no page or model call. Check the flip in both directions, slide through the prints, open a photo and replay on a phone and desktop. Reduced motion skips the animated turns.

## Local and hosted operation

Run `npm run dev` for the local layout preview. Interviews require a connected API. Without credentials, the user can explicitly preview a layout with placeholder text and photos. The interview stays in the browser draft. After connecting the writer, select **Check connection**, then **Review my plan** to confirm the story and design before composing with all three changes available. Checkout is available after composition. Accounts, counters and orders live in memory locally and reset on restart. The browser saves its draft separately.

On macOS you can also open `Start-Dear-Memori.command` in Finder. Leave its terminal open while using the app. If a browser tab outlives the server, restart it and reload the tab to resume the draft.

### Live voice

On a Mac, open `Connect-OpenAI.command` and enter an API key in the hidden Terminal prompt. The helper creates an owner-readable ignored `.dev.vars` file, leaving any existing file intact. Use **Check connection** to reload configuration. That checks for a configured key. The first API call tests whether it works. Alternatively, set `OPENAI_API_KEY` in the server environment and run `npm run dev -- --live`, or put `OPENAI_API_KEY=...` in the ignored `app/.dev.vars` file and restart `npm run dev`. Keep that file private. The Talk option says “Live conversation” when enabled. The Worker exchanges an SDP offer for an answer through [OpenAI Realtime](https://developers.openai.com/api/docs/guides/realtime-webrtc). It keeps the key server-side. The browser streams microphone audio directly to OpenAI and receives spoken answers over WebRTC. Prior interview turns and the number of photos go to the interviewer. The browser pairs transcripts in speaking order, reveals each question once playback starts and hands the conversation to Astra after approval. Photos are only eligible at card creation or revision with separate consent. The client closes voice after five minutes, on navigation, or when the tab is hidden. The client timeout is not a provider spending cap.

Realtime uses low eagerness and a silent wait tool for pauses. Five distinct prompts are the ceiling. At review, the assistant reads the plan aloud and asks for approval. A spoken yes only counts after complete playback of that version. A correction triggers a fresh proposal. When the connection ends before approval, the sender can check the saved plan and any pending transcribed correction in writing. Approval dialogue stays out of the card. Both interviews use the same conversational guidance. Live audio uses the API directly and requires microphone permission.

The Cloudflare Worker uses its own secret. With Wrangler authenticated, run `npm run check:cloud` for a read-only model listing, then `npm run dev:cloud` to use the private studio from loopback. This uses a remote service binding. It requires a working connection to Cloudflare and is disabled in public mode. Generation and interviews use the real API budget. Checkout remains simulated. Deploying code does not configure a public route. See [deployment](../docs/deployment.md). Use `DEARLY_CREATIVE_MODEL` for a different compatible model only after comparing real results. An explicitly configured Anthropic provider uses `DEARLY_MODEL` and text only.

## Privacy and limits

- The model sees the sender’s messages and photo dimensions. For writing and revisions, the browser automatically supplies OpenAI with JPEG previews up to 320 pixels on the longest side. If the browser cannot prepare all previews, the writer uses the dimensions alone. The original files stay local during generation. The dedicated hidden note and gift stay outside model requests. Anything typed into the conversation goes to the configured provider.
- Live voice uses OpenAI’s Marin voice and semantic turn detection. The Worker permits three connection attempts per draft. Realtime audio and input transcription are separately metered by OpenAI. Spoken edits have a 90-second limit. Dear Memori does not store user audio. Spoken edits require review before sending.
- A draft gets one successful creation and up to three successful changes. A question, failed response or one structural retry does not consume an extra change. Separate limits cap provider calls at 20 text interview calls, ten design attempts and ten recorded clip transcriptions per draft, with a combined daily limit of 50 calls including voice connection attempts per owner shared with the legacy API.
- Checkout uploads the approved snapshot and photos to the private store. During the private pilot, hosted access is restricted to the owner. In customer mode paid links are bearer links. Anyone with the URL can view the card until it expires or is revoked. Downloads remain readable offline.

Run `npm run check` to test with mock provider responses and bundle the Worker. The earlier assist API remains for compatibility and the separate Python pilot has its own tests. Neither drives the new creator.
