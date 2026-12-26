# Interactive birthday cards · pilot 0.2

## Release criterion

The sender copies **one link** into a messenger. A recipient on a fresh phone taps it and sees the card immediately, with no account, download, install, code or intermediary landing page. Opening the envelope is part of the gift. Refreshing and revisiting work until the sender revokes access or the link expires. A chat preview must reveal no names, images or surprises.

A link can be forwarded. Explain this before publishing. Revocation prevents future loads, but cannot recall copies already saved. Check actual messaging apps on iOS and Android before inviting senders.

## First experience

1. **Tell a story.** Offer live voice, text or a direct brief. Let people switch to typing. Ask one question at a time and skip what is already known. Aim for five active minutes including review. Ask for an ordinary detail that only these two people would recognise. Do not retain raw interview audio by default.
2. **Confirm the facts.** Review names, sign-off, story, tone, exclusions and any actual gift. Correct transcription mistakes. Never invent memories, quotes, tickets or commitments. Request permission before using photos. Separate a deliberately recorded voice gift from interview audio.
3. **Make it feel tangible.** The visual prototype should feel like receiving an object. Try an addressed envelope, a fold, paper texture, a tactile surprise. Preserve a clear route to the message with touch, keyboard and reduced motion. A hidden joke must never block the ending.
4. **Build around the detail.** For a sibling famous for long shortcuts, let the recipient trace a ridiculous detour to a breakfast invitation. For a quiet dedication, a single unfolding note can be enough. Test whether swapping the name would make the interaction lose its meaning.
5. **Preview and approve.** The sender tests the complete experience on a phone. A requested edit invalidates the old preview. Preserve unrelated content. Publish only the revision explicitly approved by the sender.
6. **Share and manage.** Return the link and its expiry, with controls to revoke or delete. A new approval after revocation issues a different link. Keep operator tools and sender controls off the recipient page.

## Build order

- **Backend slice** — Confirmed brief in, manual agent generation and human review, sandboxed preview, approved link out. Use fictional material until a private hosting and retention policy is in place.
- **UI slice** — Build one convincing tactile experience, mobile sender flow and a real messenger round trip. Keep the rendering contract independent of the creative style.
- **Interview slice** — Compare voice and text using the same editable brief. Add private asset upload, consent and deletion, then a reliable way for the sender to return when a preview is ready.
- **Pilot** — Five real birthday attempts including two regular coding-agent users. Log starts, dropouts, active time, what was difficult, revisions, confirmed sends and spontaneous reactions separately. A link load is not proof of sending. Compare against what those users would create themselves.
- **Next decision** — Tentative goals are four sends and three unaided mentions of a personal detail. Keep pending birthdays and absent feedback distinct. Automate the most costly repeated step. Test a real paid follow-up before building checkout.

## Before live use

Isolate the delivery origin, limit request rates and upload sizes, schedule deletion, and test link expiry, rotation, preview privacy and backup removal. Keep personal data out of analytics. Never publish unreviewed agent output. Ensure all recipient assets can run without external network access. No public card directory.
