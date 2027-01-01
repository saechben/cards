# Dear Memori on Cloudflare

The site and checkout use **Dear Memori**. Existing Cloudflare resources, environment variables, browser storage keys and session cookies keep their original identifiers so deployed data and saved drafts remain accessible.

| Resource | Purpose | Updated by |
| --- | --- | --- |
| Worker `dearly-cards` and static assets | UI, API and engine | Code deployment |
| D1 `dearly-orders` | Orders, account preview status, access tokens and generation counters | SQL migrations and Worker |
| Private R2 `dearly-samples` | Gallery catalog, artwork and films under `v1/` | Separate operator upload |
| Private R2 `dearly-private-cards` | Delivered cards under `cards/`, private account previews under `account-previews/` and encrypted walkthrough links under `shares/` | Worker jobs, checkout, sharing and deletion |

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

## Private preview

The default configuration disables workers.dev and preview URLs. The Worker verifies the Cloudflare Access assertion before serving any asset or API response. Missing identity configuration fails closed. To enable an owner preview, configure a Cloudflare Access self-hosted application for the intended hostname with an owner-only allow policy. Set Worker secrets `ACCESS_TEAM` (the full team origin without a trailing slash), `ACCESS_AUD` (application audience) and `OWNER_EMAIL`. Attach the matching route and verify signed-in and anonymous access separately.

The loopback-only dev server uses an in-memory database for demo orders. Never expose it via a public tunnel. Deployment does not migrate browser drafts or local demo orders. In private mode, an authenticated developer can run `npm run check:cloud` and `npm run dev:cloud` in `app/`. The StudioPreview service binding can use the configured writer, voice and studio routes. It cannot access order history, checkout or downloads.

The default cloud check and CI only request the OpenAI model list. A 403 explicitly identifying a missing `api.model.read` scope produces a warning because a restricted key may still allow generation. Other errors and missing models fail the check. A successful inventory does not verify billing, quotas or generation quality.

To check actual generation on a private deployment, manually run `npm run check:cloud -- --generate` from `app/`. This replaces the inventory check with two billable synthetic requests to the configured chat and creative models. Each request allows at most 600 output tokens and the workflow makes no retries. The check saves only pass/fail flags. It uses no customer data and is disabled in CI and on public deployments.

## Invite-only walkthrough

Use this before setting up Stripe. Provision the Google web client with the exact callback `https://<host>/auth/callback` and configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TESTER_EMAILS` and `OPENAI_API_KEY` as Worker secrets. Use a comma-separated list of invited Google email addresses. Set only the Actions variable `DEARLY_PREVIEW_HOSTNAME` to the approved bare hostname. Keep `DEARLY_HOSTNAME` unset. Deploy main after checking the zone and existing DNS records. The generated configuration chooses `DEARLY_MODE=walkthrough` and rejects simultaneous preview and public hosts.

By default, anonymous visitors can see the sign-in page and its branding assets. Google invitations are checked against verified accounts on every session lookup. Both invited accounts and password guests may spend real API credits on text, voice, generation and edits. The preview blocks live sales and the local studio binding. The optional sandbox below is the only checkout path in this mode. Drafts are stored locally in the signed-in browser. Avoid using this mode after selling cards because it disables delivery and payment notifications.

The optional stamp surprise uses a separate picture and a short note. The browser converts that picture to a still JPEG up to 720 pixels on the longest side and 400,000 characters in its data URL. Keep both fields out of interview and editing requests, album images, diagnostics and design templates. Check the stamp in the sender preview, encrypted link and downloaded card. Changing the surprise in Preview costs no AI edit. Anyone with the finished card can discover the surprise.

The invited preview also offers classic still memes from [Imgflip](https://imgflip.com/api). Opening the stamp panel loads only the fixed filenames in `public/make/memes.js` through the authenticated Worker. The image provider receives no card, account, browser headers or caption. The selected JPEG travels inside the card. Personal uploads work independently of the catalog. Keep these third-party templates out of the paid storefront until reuse rights have been confirmed.

The optional **Create a share link** action uses `0005_shares.sql`. The client sends an AES-GCM encrypted snapshot of only the finished card and used images to `POST /api/share`. The sender must have composed the card under the same account. Each account can create ten links per UTC day. D1 stores the UUID, sender scope and expiry. The link fragment carries the UUID and the per-copy key. Avoid sharing links in diagnostics or support tickets.

Anyone with the full link can open the isolated `/card` reader. It posts only the UUID to `/api/shared`. The reader, its static dependencies and this read endpoint are available without signing in. Check that the editor, gallery, config and generation routes remain gated. After edits, the old link still shows the earlier snapshot. The sender can disable it from the preview with `POST /api/revoke` and create another. Revoke before losing access to a guest session or local storage. Before switching modes, remind guest senders to revoke sensitive copies, as guest access ends at cutover. Signed-in Google senders with the original browser draft can still revoke their own previous links in the public studio. Reads stop on revocation or after 30 days, and the scheduled Worker retries expired object removal. Links keep working in public mode until expiry, while creation of new free links is limited to the walkthrough.

The additive migration `0003_templates.sql` enables a shared collection of design choices. Verify `GET /api/templates` requires a session and returns only theme, lettering, motion and the four design settings. Create two synthetic cards with the same design and check they share a single entry. Opening a template must always start with the current sender’s own photos and interview. No older browser drafts are imported.

Check `?lang=de` and `?lang=en` at the gate and after sign-in. During a voice interview the `voice_startup` log records the elapsed milliseconds from microphone permission to first audio. Compare it separately from time spent on permission prompts.

### Friends preview

The password option requires HTTPS, the sign-in limiter, walkthrough mode and the Worker secret `PREVIEW_PASSWORD_HASH`. Use a high-entropy random password unique to this preview. The secret is its lowercase SHA-256 hex digest. A fast digest is appropriate only for a generated, high-entropy token. Keep the original in a password manager or a private, ignored file. Never put it in a URL, an Actions variable or the repository. From `app/`, a new password can be provisioned from a protected file with the following command.

```sh
node -e "const fs=require('node:fs'),crypto=require('node:crypto');process.stdout.write(crypto.createHash('sha256').update(fs.readFileSync('private/preview-password.txt','utf8').trim()).digest('hex'))" | npx wrangler secret put PREVIEW_PASSWORD_HASH
```

Changing the secret revokes active guest sessions. Removing it with `npx wrangler secret delete PREVIEW_PASSWORD_HASH` disables the form and leaves invited Google accounts available. Never reuse an earlier value. Anyone who receives the password can sign in. Browser-specific guest identities have independent drafts and limits. A 7-day session can be renewed with the password while a 30-day browser cookie preserves the draft identity. Explicit sign-out clears that identity. Opening another browser or clearing cookies starts a fresh guest allowance, so keep the aggregate caps active.

### My cards and private previews

Apply `0010_account_previews.sql` before updating the Worker. It adds the preview index and associates new orders with their source previews. For this rollout, let old public generations finish and allow their 30-minute pickup window to elapse before deployment. New public job IDs are scoped to the billing mode.

Signed-in public customers can save a generated preview from the story and design review. Saving is on by default for new cards. Existing device-only cards require opting in on the next edit. Unfinished interviews and original image files stay out of the account library. The local demo shows browser drafts and a link to the public sign-in page. The private walkthrough keeps its own storage and sharing rules.

The browser waits for the server to acknowledge the pending job before saying it is safe to leave. D1 records a pending job for up to 20 minutes. The running job keeps the interview in memory. A Worker restart during generation can still interrupt it. On success, the job saves the generated design, resized photos, framing and hidden surprises in the private bucket. The owner can open this preview for seven days using the same login method. A new successful save replaces the previous version. A failed edit leaves the previous preview available. The editor keeps manual changes made after the last generation on the device until the next saved edit or creation of the share link.

Creating the share link retires the matching private preview. It starts the 30-day delivery period. Removing an account preview preserves local drafts and delivered cards. The scheduled Worker deletes expired or retired copies and retries failed object deletions. The existing browser pickup logs describe local saves independently of account storage.

For a release check, use a test account, submit a fictional card, wait for the safe-to-close message and close the tab. Reopen My cards on a different browser with the same account. Verify hidden content, photo framing, remaining edits and the option to create a share link without paying again. Confirm a second account cannot see the preview. Check opt-out separately and verify that no account preview appears.

### Recovering a card after a reload

The generated Worker configuration binds `STUDIO_JOBS` to `StudioJob` and registers the class with the `studio-jobs-v1` migration. Keep the pending I/O compatibility flag when deploying with the current compatibility date. A single alarm records a timestamp and waits for the existing task during longer disconnects. It cannot start a generation.

Generation and edits return HTTP 202. The signed-in browser checks `/api/studio-job` with the same draft and job IDs. Polls wait up to ten seconds and use a separate rate limit. The final response includes `X-Dearly-Job: complete`. Successful previews stay in memory until the browser acknowledges its local save or for up to 30 minutes from completion. Older clients without the updated notice and failed results retain the ten-minute maximum. Polls never extend the deadline. The pending I/O compatibility flag and timers of at most ten minutes keep an idle object available between checks. Avoid deploying during active builds because a runtime restart can discard in-memory results.

When investigating a completed generation, match its random `ref` with the `pickup` stage. `preview_saved` means a browser acknowledged its local save, `preview_unclaimed` means no client collected the result before expiry, and `preview_unconfirmed` means a client requested the result but no confirmation arrived. An unconfirmed preview may still be saved locally. The `ms` field here measures time since completion. A runtime restart can interrupt delivery before any of these events.

For `job_missing` or `job_expired`, resume the saved draft in the same browser and account. A retry is explicit. If the original generation never finished, the next request can reclaim its abandoned reservation after ten minutes. A matching receipt allows the studio to return a reserved card slot to the correct day. Legacy locks have no receipt. Successful cards and metered AI attempts keep their counters.

### Finding failures

In the Cloudflare dashboard open Workers & Pages → dearly-cards → Observability → Logs. Filter for the support code in `ref`, or search for `dearmemori` and narrow by `code`, `route`, `stage`, `status` and elapsed `ms`. A login denial returns a redirect and a `login_denied` event. A `provider_quota` event calls for checking key spend and credits. A `local_limit` is a studio allowance. Check the stage for voice, conversation or card composition failures. For `provider_timeout`, a `timeoutSource` of `deadline` means the Worker reached its time limit. A value of `upstream` means the provider returned HTTP 408 or 504. The field is absent if the cause is unknown. A `browser_error` reports a fixed category. A `voice_*` failure stage distinguishes transport loss, missing transcripts, provider errors, microphone or playback failures, interview limits and reply or review timeouts. A bare `voice` category from an older client cannot identify the cause. Browser reports are best effort and may never arrive when offline.

The generated Worker config enables custom logs, disables invocation logs and traces, and redacts query strings. Keep event labels fixed. Never log exception objects, request or response bodies, headers, account identifiers, URLs, draft text, images or voice data. Test login, an unauthenticated config request and a synthetic failure before inviting friends.

Check anonymous access to the root, gallery, config and studio, then try an invited and uninvited account. To disconnect the preview, detach the custom domain in Cloudflare and remove the preview hostname variable. Remove stale route and mode settings in the Worker as well. To move to the public sandbox, remove the preview variable before configuring the public hostname. Confirm user authorization for public access first.

## Customer launch

### Choose the site and identity

1. Confirm the name, seller, publishable business address, support inbox, total CHF price, refund process, sales territories and customer terms. Review the privacy and terms drafts, processor arrangements, tax treatment and rights to the gallery content before publishing. The pilot quote is CHF 1.99 per paid card, charged once. Verify the total and the free offer before enabling sales. Hosted access lasts 30 days. A downloaded copy is independent of the hosted link.
2. Use a dedicated hostname in an active Cloudflare zone that you control. Check for conflicts with existing DNS records. Keep the private R2 buckets off public domains. An owner-only Cloudflare Access application must not cover the public site, Google callback, recipient or Stripe routes.
3. Create a Google OAuth web client. Authorize the exact URI `https://<host>/auth/callback`. Configure the consent screen, support contact, privacy and terms pages, and initially restrict access to your testers. These basic identity scopes are exempt from the [Google test user restriction](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview). The Worker checks the invitation list after Google verifies the email and on each session lookup. Sign-in uses verified Google identity. Customers never need a model API key. Server sessions expire after seven days. The browser keeps account-scoped drafts until deleted. Completed orders are accessible on other devices through My cards.
4. Configure Stripe in a sandbox first. Add the signed snapshot webhook `https://<host>/api/stripe-hook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired` and `charge.refunded`. Complete the Stripe business profile, customer support and receipt branding. Verify the business address Stripe displays. Keep test and live endpoint secrets separate.

### Private Stripe test

Keep `DEARLY_PREVIEW_HOSTNAME` and the existing invitation gate. Use the four sandbox webhook events above. Configure the Worker secrets `STRIPE_MODE=test`, `ENABLE_SALES=no`, the sandbox API key and the matching webhook signing secret. Set `STRIPE_TESTER_EMAIL` to one invited Google account. Set it last to enable testing, and remove it to turn testing off. Do not mix sandbox and live keys.

Sign in to the normal preview with that Google account, then open `/?stripe=test#create`. Use a fictional card and Stripe test payment details. This flow stores the finished card in private R2, skips the free offer and returns to the same test view after payment or cancellation. Only the signed-in tester can open its order links. Test the first-card offer separately in the public test storefront. The usual URL still offers free preview sharing and keeps the original AI allowances.

### Check delivery without taking payment

The private walkthrough can verify incoming live events using the separate live signing secret before a Checkout API key exists. This does not open sales. Use Stripe's sandbox for payment and refund simulations.

After both live secrets are present, an operator can select **Cards → Run workflow → main** and enable `verify_live_webhook`. This is a separate manual run against the deployed walkthrough. It creates one unpublished CHF 1.99 live Checkout Session with no card, buyer or payment information, immediately requests expiration and waits for the signed event to expire a temporary order. It never uses the payment page. The job reports only configuration, creation, expiration, delivery and cleanup flags. A successful response from the expiry API alone cannot pass the check.

If expiration is unconfirmed, check the session in Stripe and expire it there if necessary. If receipt is unconfirmed, check delivery attempts for `checkout.session.expired` before running another check. Delivery can take longer than the 25-second observation window.

### Provision server settings

Use the Cloudflare dashboard for Worker secrets, or run `npx wrangler secret put NAME --name dearly-cards` interactively. Do not put secret keys in variables, source files, command arguments, Actions logs or chat. Use the existing OpenAI project key if already configured. Never put a customer email, seller address or payment key in this public repository.

| Setting | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Server project for chat, realtime audio, transcription and card generation |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth web client |
| `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY` | Optional public Firebase Auth web client configuration. Set both as Worker variables only after enabling Email/Password. Never use a server key. |
| `TESTER_EMAILS` | Comma-separated verified sign-in email addresses, including the owner. Use a Worker secret. Until `STRIPE_MODE=live`, an empty list denies all public creator sign-ins. Invitations never restrict signed Stripe notifications or opening a card with its share token. |
| `STRIPE_MODE` | Start with `test` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Matching test credentials, including the signing secret for this exact endpoint |
| `STRIPE_LIVE_SECRET_KEY`, `STRIPE_LIVE_WEBHOOK_SECRET` | A restricted live key for reading and creating Checkout Sessions and the distinct signing secret from the live endpoint. Store both as Worker secrets. |
| `SUPPORT_EMAIL` | Dedicated public inbox for the footer, account help, privacy and terms pages, and Stripe Checkout. It can be configured before opening sales. |
| `SELLER_NAME`, `SELLER_ADDRESS` | Set as Worker secrets. Live checkout requires both and a valid support inbox. Only the public live `/impressum` page renders these details. It requests no indexing or caching. Anyone can still read or copy it. Test and paused storefronts omit them. |
| `ENABLE_SALES` | Leave unset or set to `no` during testing. The exact value `yes` enables live sales only with all other requirements present. |
| `FIRST_CARD_FREE` | Public test and live storefronts offer one free card per verified account and mailbox by default. Set to `no` to stop new claims. The private walkthrough stays free and separate. |

Set the Actions repository variable `DEARLY_HOSTNAME` to the approved bare hostname only when ready to publish the test site. Run the Cards workflow on main. The deployment configures an HTTPS custom domain, `APP_ORIGIN` and `DEARLY_MODE=public`. Provision custom-domain permissions on the deployment token for the selected zone if needed. Public mode disables StudioPreview. To prevent accidental sales, incomplete billing configuration disables new orders. A public test site still spends real AI credits. Verify that an unlisted Google account cannot sign in and a removed tester loses creator access. Keep Stripe in test mode throughout this trial.

### Email sign-in

The public site offers email alongside Google when both Firebase settings and the sign-in limiter are present. On the Firebase project enable Email/Password and email enumeration protection. Use a dedicated web key restricted to Identity Toolkit API, Token Service API, the production HTTPS origin and the Firebase email action handler origin. Keep the Firebase project stable. Its ID is part of each email account’s identity. Removing either setting disables email access, including existing email sessions.

Passwords go directly from the browser to Firebase. Test a new signup, a verified sign-in, a reset link, and a return to the original studio route. The Worker accepts only a fresh, verified password sign-in token for this project and returns an opaque session cookie. A password reset does not revoke a Dear Memori session already issued. Sign out on shared devices. To suspend a sender, disable the Firebase user and revoke their active Dear Memori sessions.

Orders and device drafts belong to the original sign-in method. The free-card receipt also records a mailbox hash. Gmail dots and plus aliases share a receipt. Older Google receipts gain that hash on the next visit by their original Google owner.

### Payment before generation

Apply `0011_creation_sales.sql` after the preview migration and before releasing the updated Worker. The public test and live storefronts use `prepay`. Existing completed previews keep their previous checkout path. The local demo, private walkthrough and its separate Stripe sandbox retain their existing behavior.

1. The sender signs in, completes the interview and reviews the proposed story and design. Photos and interview notes stay in the browser draft during checkout.
2. The first generation reserves the introductory offer for that draft. Successful creation consumes it even when the sender leaves before delivery. A failed generation releases the reservation. Test and live records are separate and survive deletion and link expiry.
3. For each later card, the sender accepts the price and terms, then confirms payment through Stripe. The Worker verifies the payment for that account, environment and draft before allowing generation. Closing or cancelling an unpaid checkout cannot start generation. The profile lists unfinished orders. A paid order can resume after a failed generation without a new charge.
4. The sender can make up to three successful edits. A private account preview is available for seven days if enabled. The sender can use their saved device draft to finalize the card within 30 days of generation or the last successful edit. Finalization uploads the approved snapshot, issues a link for 30 days and enables the HTML download.

### Public tour during the private trial

With the preview hostname configured, set the Actions variable DEARLY_PUBLIC_PREVIEW to yes and deploy to allow anonymous visitors to view the homepage, sample cards, planned price and terms. Review samples for publication first. Creation and billing stay gated. The invitation page is /?signin=1 and search indexing remains disabled. No seller name or address is returned to anonymous visitors in this mode. Remove the variable and redeploy to restore the private front page.

### Pilot checks

Migration `0008_order_amount.sql` records the amount in rappen and fixes the checkout language per order. A pre-existing Stripe session retains its original CHF 10.00 total. Test a new CHF 1.99 session in each language, reload a previous receipt and check that a stale quote requires fresh consent. Delivered cards are available from the account while their links are active. An unfinished interview still requires the original browser draft.

The introductory price is CHF 1.99 across countries. Check the same amount in both languages and verify that the browser requests fresh consent if a quoted price changes. Stripe Adaptive Pricing is disabled. A private Stripe sandbox always skips the free offer. Public accounts can claim one free card by default. Set `FIRST_CARD_FREE=no` to stop new claims. Check customer tax and reporting requirements separately. Pausing sales hides checkout links but does not expire sessions already open at Stripe.

The Worker logs one ai_usage event for each hosted OpenAI Responses call that reports usage, including unsuccessful validation and retries. Hosted revision calls also report editMode (patch, full or repair) and effort (low, medium or high). All labels come from fixed lists. Use the edit stage on the final request log for end-to-end Worker time. The event includes inputTokens and outputTokens. The cachedInputTokens and reasoningTokens counts are already included in those totals. Do not double count them. Use the provider's final bill for audio, cache charges, missing usage and requests that timed out.

For a quick pilot comparison, use existing D1 counters and Stripe’s paid order report over the same UTC days. The counts include retries, so compare variable costs against all previews, including abandoned ones. Run after cutover and omit any days shared with the walkthrough. Retention is about 30 days. No card content or customer IDs are needed.

```sql
SELECT draft AS day_utc,
       SUM(CASE WHEN kind='cards' THEN calls ELSE 0 END) AS drafts,
       SUM(CASE WHEN kind='composition' THEN calls ELSE 0 END) AS writer_calls,
       SUM(CASE WHEN kind='conversation' THEN calls ELSE 0 END) AS interview_turns,
       SUM(CASE WHEN kind='transcription' THEN calls ELSE 0 END) AS voice_notes,
       SUM(CASE WHEN kind='realtime' THEN calls ELSE 0 END) AS voice_attempts
FROM creator_budget
WHERE owner='public-total' AND kind IN ('cards','composition','conversation','transcription','realtime')
GROUP BY draft ORDER BY draft DESC LIMIT 30;
```

### Verify with test users

- On a new verified account, create the first card and leave the preview without sharing. The next card should require payment after plan review, even on a different day. Open the first card from My cards, edit it and generate its 30-day link and HTML download without paying.
- Try two simultaneous free requests with the same verified mailbox. Only one may reserve the offer, and a stale claim must never start a payment. Test a failed initial generation and retry.
- Check Google sign-in, sign-out, declined sign-in, lost sessions and switching accounts on one device. Verify customer B cannot view customer A's drafts or order list.
- Create a synthetic card by text and voice. Try pausing mid-thought, confirming automatic photo framing, restoring a crop and applying three edits. Confirm that preview and approved content agree.
- Run a Stripe test checkout, cancel and retry, then complete a payment. Confirm receipt settings and webhook deliveries in Stripe. Close the browser before the payment returns and recover the order from the profile. Reopen the original draft and force a generation failure in the test harness. Check the retry uses the same paid order and replaying a successful payment event never issues another link.
- Open a paid link in a signed-out browser and test the HTML download offline. Test manual deletion, full refund, expiry and failed payment. Confirm guest delivery never exposes draft or interview fields.
- Verify that the gallery is complete and the correct seller contact is displayed. Use the provider dashboards for errors, billing alerts, disputes, webhook retries and usage.
- The scheduled job runs every 15 minutes. Check D1 and R2 cleanup for expired cards, sessions and checkout data. Record financial information separately in the payment system. Card history expires and is not an accounting ledger.

### AI cost and sign-in controls

In both the walkthrough and public modes, `worker/budget.js` reserves usage in D1 before contacting a provider. Daily limits reset at 00:00 UTC. Account limits follow the verified identity across devices or the guest identity in one browser. Public accounts see a notice when a limit affects them, with the reset time in the browser’s local timezone. The private walkthrough still shows remaining allowances. The daily limits protect the studio’s capacity. The free offer applies once per verified account and mailbox, regardless of daily resets. A guest cannot claim it.

| Daily operation | Per account | Across all accounts |
| --- | ---: | ---: |
| New cards during the invite-only walkthrough | 5 | 20 |
| New cards in public mode, including paid cards | 8 | 8 |
| Writer attempts including edits and corrections | 12 | 40 |
| Text interview turns | 30 | 150 |
| Voice connection attempts during the invite-only walkthrough | 10 | 20 |
| Voice connection attempts in public mode | 2 | 8 |
| Dictated notes | 8 | 32 |

Each draft permits up to three live voice connection attempts, including failed provider calls. This per-draft limit persists across daily resets. Both voice and text interviews require an available new card slot.

The combined account ceiling is 50 AI attempts per day. Each card allows three successful changes. A question, failure or layout preview releases its new card reservation. Provider attempts still count. A change requires a prior completed draft for the same account. Existing edits remain available when new card slots run out, subject to the writer attempt ceiling. The site also bounds interview and revision context to 24,000 serialized characters.

Cloudflare rate limit bindings slow short bursts, with 15 sign-in or callback requests per minute per source IP and 12 AI requests per minute per account. Those counters are approximate and local to each Cloudflare location. D1 enforces the daily totals independently. For live audio the browser closes after five minutes. A separate Workflow uses the provider’s call ID to request hangup after 315 seconds, allowing for setup. Check the `dearmemori-voice-cutoff` workflow for failures. Its payload is limited to the call ID.

Set the Worker secret `PAUSE_AI=yes` to stop new creator calls without disabling sign-out, customer order lookup or delivery. This does not cancel requests already underway. Set the project key’s spending limit and alerts separately. A request count is not a currency cap. Verify key permissions for Responses, Audio, Realtime and model listing, and rotate before expiry.

### Activate or pause sales

1. With operator approval, add the four snapshot events listed above to the live account at the same HTTPS endpoint. Store the dedicated live pair while the walkthrough is active. Keep `STRIPE_MODE=test` and `ENABLE_SALES=no`. The walkthrough verifies each notification with the corresponding signing secret. Staging credentials alone leaves the invitation gate and sandbox checkout in place.
2. Before launch, finish pending sandbox tests and confirm the public seller details, terms, territories and payment configuration. Set `STRIPE_MODE=live` while still in the walkthrough. Replace the preview hostname with `DEARLY_HOSTNAME` and deploy. Public live mode opens Google sign-in to verified users even while sales are paused. Only live notifications and live orders are accepted here. Deployments with either dedicated live setting require the full pair.
3. Set `ENABLE_SALES=yes` last. Verify the public seller details, currency, price and first-card offer. To pause, set `ENABLE_SALES=no` without changing the domain, Stripe mode or secrets. This blocks new checkout requests and suppresses resume links while preserving payment notifications, existing orders and recipient access. Expire any already-open unpaid sessions in Stripe separately.

For a full rollback, explicitly remove the custom domain and public mode settings in Cloudflare as well as the Actions variable, then redeploy. Retain the database and buckets.

## Creator feedback

At the end of preview, senders can answer “Would you send this card as it is?” and optionally leave a short comment. This works in the private walkthrough and in public mode. The same-origin endpoint requires a sender session, accepts only the rating, comment, interface language and a random retry key, and uses an independent rate limit. It does not call the writer. Feedback is separate from cards, billing, accounts and reusable designs.

Review responses in the Cloudflare D1 console for `dearly-orders`. The app has no feedback read endpoint. This query shows the latest 50 responses.

```sql
SELECT datetime(created_at/1000, 'unixepoch') AS utc, language, rating, comment
FROM creator_feedback
ORDER BY created_at DESC LIMIT 50;
```

## Search and AI discovery

Only the live storefront publishes the bilingual homepage, public sample pages, `/sitemap.xml` and `/llms.txt`. The English homepage canonical is `/` and the German one is `/?lang=de`. The homepage and individual examples support an explicit `Accept: text/markdown` request. Update the editorial fields in `app/worker/occasions.js` alongside changes to the four public sample films. Keep user cards and account URLs out of this list.

After deploying, check the actual `/robots.txt` because Cloudflare can prepend crawler rules. The search and user-agent groups permit discovery. The training-only groups are separate. Verify all 10 URLs in the sitemap, with their respective language, canonical, price and example videos. Test-mode, creator, sign-in and recipient views should not be indexed. Robots directives are advisory. Keep all existing authentication and access checks.

The optional Worker setting `GOOGLE_SITE_VERIFICATION` supplies the public HTML tag value for the brand's Search Console URL-prefix property. Keep it configured while the property is active. The property uses the HTTPS origin and its sitemap is `/sitemap.xml`.

For IndexNow use a dedicated random 32-character lowercase hex Worker secret named `INDEXNOW_KEY`. The Worker serves the matching verification file at the root on live deployments only. Only send the canonical URLs from the sitemap. Do not reuse a payment, deployment or AI key. This verification file is intentionally public to anyone who knows its URL. Keep the key and its URL out of the repository, templates and site navigation.
