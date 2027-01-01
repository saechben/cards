# Dear Memori

The tiny barn owl in aviator goggles carries a red heart several times its size. That mismatch is the joke in *Moving Day* and the reason the line **“Too much for a text.”** works. In German, use **“Zu viel für eine Nachricht.”** Keep the owl’s heart-shaped face, cheerful expression, red heart and wordmark recognizable. Let the memory inside the heart change with each story.

## Where the brand belongs

- **Homepage.** Place the headline and courier side by side against a blue sky. On narrow phones, stack the headline, owl, short product description and red create button. Keep examples in the navigation and gallery. Show the free first-card offer when applicable and give the price before purchase. Let the clouds meet the cream background where the examples begin.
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

- Use `.pill` for the main action, with a navy outline and red fill. Keep the header version light and the fixed header sky blue at every scroll position. Use underlined links for secondary actions and a visible focus ring for keyboard navigation.
- The still `public/media/barn-owl.webp` contains the whole courier. The homepage reuses it for the wings and the hanging heart. Keep the feet aligned with the straps and loop the flight while visible. Pause offscreen and respect the visitor’s pause control.
- With reduced motion enabled, show the still courier, keep films paused until requested and let people advance examples by chapter. The loading estimate and status must remain understandable without movement.

Check English and German at phone and desktop widths with the sign-in controls and actual offer text present. Use the storefront for prices and eligibility. Keep sample packs and personal content separate from the public interface artwork.
