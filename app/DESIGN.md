# Dear Memori

The tiny aviator carries a red heart several times its size. That mismatch is the joke in *Moving Day* and the reason the line **“Too much for a text.”** works. In German, use **“Zu viel für eine Nachricht.”** Keep the bird, heart and wordmark recognizable. Let the memory inside the heart change with each story.

## Where the brand belongs

- **Homepage.** Place the headline and courier side by side against a blue sky. On narrow phones, stack the headline, bird, short product description and actions. The red button starts a card. The adjacent action opens a real example. Let the clouds meet the cream background where the examples begin.
- **Gallery.** Let people choose a card by its cover, then open it or watch the film. Keep the cover’s hit area still while the artwork lifts on hover or keyboard focus.
- **Studio.** Use paper, clear step names and one prominent next action. Give photos and interview replies room. Bring the courier back while the sender waits. Mark the wait as an estimate and keep recovery actions readable if a request fails.
- **Recipient experience.** The sender’s memories, photos and visual preferences determine the card’s type, colors, pace and surprises. Keep the courier and campaign copy outside the card. In preview, style the editing controls separately from the artwork.

## Palette and type

Use the custom properties in `public/style.css` and the studio overrides in `public/make/walk.css`. The table records their intended roles.

| Token | Value | Use |
| --- | --- | --- |
| `--ink`, `--navy` | `#091733` | Headings, wordmark, outlines |
| `--red` | `#dc1c30` | Primary actions and short emphasis |
| `--paper` | `#fff6e2` | Page and studio background |
| `--cream` | `#fff0ce` | Warm illustration details |
| `--sky` | `#5bbfee` | Top of the homepage sky |
| `--sea` | `#d8f1fd` | Studio drop zone and selected options |
| `--sheet` | `#fffefa` | Studio fields and photo borders |
| `--gray` | `#465266` | Studio supporting copy |
| `--signal` | `#bd192b` | Active step and other small studio accents |

Use **Fraunces 800** for the wordmark and headings, **DM Sans 400/700** for reading and controls, and **Caveat 600** for occasional handwritten hints. Reserve the tilted lettering, cream offset and red underline for the campaign headline. Keep text live so the German headline can fit at its own size.

## Interaction and motion

- Use `.pill` for the main action, with a navy outline and red fill. Keep the header version light. Use underlined links for secondary actions and a visible focus ring for keyboard navigation.
- The still `public/media/courier.webp` contains the complete bird. Overlay the seven poses in `flight.webp` only after decoding succeeds. Keep the feet aligned with the straps. The flight settles after about four seconds.
- With reduced motion enabled, show the still courier, keep films paused until requested and let people advance examples by chapter. The loading estimate and status must remain understandable without movement.

Check English and German at phone and desktop widths with the sign-in controls and actual offer text present. Use the storefront for prices and eligibility. Keep sample packs and personal content separate from the public interface artwork.
