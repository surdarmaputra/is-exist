# Design direction: The bar

Approved by the owner on 2026-12-28 ("Yes go ahead"): direction A plus every default in the plan.

The owner's brief, word for word: "to be clean and simple with micro animation and interactions, keep the existing functionalities intact, focus on a big search bar and result like existing with a new look".

The images here are the reference for "does the build match". `mockup.html` is interactive (open it in a browser). Its code is a picture for a decision, not production code: rebuild it with React components.

| File | Shows |
|---|---|
| `home-desktop.png` | Idle page, with the round 2 colours |
| `scanning-desktop.png` | Mid-scan |
| `results-desktop.png` | Finished scan, with the round 2 colours (sample results) |
| `mobile-results.png` | Finished scan at 390px, with the round 2 colours |
| `colour-reference.css` | The overrides that produced the round 2 images. Fold them into `src/styles.css`; don't ship the file |
| `mobile-home-scanning-results.png` | The same three states at 390px |
| `motion.gif` | Validation error, scan, hover, retyping |

## Round 2: colour and name

Approved by the owner on 2026-12-28 ("go"). Their words: "the UI too plain, make some color highlight but not too much". This section wins over anything below or in the older images (`scanning-desktop.png`, `mobile-home-scanning-results.png`, `motion.gif`, `mockup.html`), which still show layout and motion correctly.

- **Name:** the site is called `does-it-exist`. The h1 stays "Is it taken?".
- **Search:** the bar's border and the button are coral `#ff5a3c`. Button text and icon are ink, hover is `#ff7259`.
- **Logos:** always in the platform's own colour (`--brand`), grey `#a9afb7` while that row is still checking.
- **Platform list:** each platform sits on a 9% tint of its own colour, 8px apart.
- **Tallies:** tinted blocks, radius 14px. Taken `#eef0f2`, free `#d9f5e4` with `#07633a` text, unverified `#ffedc2` with `#6f4700` text.
- **Group titles:** labels in the same three tints, radius 9px. Checking stays plain.
- **Free rows:** `#f1fbf5` on hover.
- **Long names:** the text in the bar shrinks to fit, down to 20px, so a name like `gedepandanbali` is readable in full at 390px. Beyond that it scrolls.
- The page stays white. No gradients, no coloured band behind the search, no other new colours.

## Idea

The search bar is the interface. It is the largest thing on the page, it shows the scan's progress by filling, and it never leaves the screen's top once a scan starts.

## Colour

| Token | Value | Use |
|---|---|---|
| ink | `#15171a` | Text, bar border, button |
| muted | `#5d636b` | Secondary text |
| line / soft | `#e4e6e9` / `#f5f6f7` | Row dividers / hover background |
| accent | `#ff5a3c` | `@`, caret, focused bar border, brand dot. Never small text |
| accent text | `#c93a1e` | Errors, link hover |
| accent fill | `#ffe4dc` | Scan progress inside the bar |
| free | `#0b7a45` | Free status, tally and group title |
| unverified | `#8a5a00` | Unverified status, tally and group title |

The page is white. Taken is neutral ink, so free stands out. No gradients, glass, cards or coloured blobs.

## Type

Onest (variable, self-hosted WOFF2, latin). Bar input 48px desktop and 32px mobile, weight 500. H1 60px / 44px, weight 600, tracking -0.04em. Handle and tallies 32px / 26px. Rows 16px. Nothing below 14px. Digits are tabular.

## Layout

- One column, 1080px maximum, 32px side padding (18px on mobile), left-aligned.
- Bar: 116px high, radius 24px, 2px border. Mobile: 84px, radius 20px, icon-only button with an accessible name.
- Idle: title, one-line intro, bar, help text, then the 22 platforms as a wrapped list (two columns on mobile).
- Results: bar at the top, then handle, cache note with refetch, tallies, and groups in the existing order (Taken, Unverified, Free, Checking), alphabetical. Rows sit in two columns, one on mobile.
- Logos are single-colour SVGs that take the platform's colour on hover.

## Motion

Ease-out `cubic-bezier(.16, 1, .3, 1)`, 200 to 620ms, no bounce.

- Submit: the bar slides from its idle position to the top (620ms).
- Scan: the accent fill grows across the bar with each answer, then fades when complete.
- Rows: a row that changes group or column fades in at its new place (380ms). A row that only shifts slides vertically. Rows never fly sideways or cross each other. Paint answers that arrive close together in one update.
- Tallies tick when they change. Waiting rows show a shimmer.
- Invalid name: the bar shakes once (320ms) and the message replaces the help text.
- Focus: the `@` tilts. Hover: arrows nudge and logos take their colour.
- Retyping after a scan clears the results as today, but the bar stays at the top.
- `prefers-reduced-motion`: every change is instant.

## Not in the mockup

- Scan error: the message replaces the footer line in accent text with `role="alert"`. Rows already answered stay.
- Cache note appears only for cached results, with its real age.
- Long handles (39 characters) wrap in the results title and scroll inside the input.
- Share image and icon use the same white, ink and coral look.

## Must not change

All 22 checks, statuses and their words, the platform home links, `visit` and `inspect` links, refetch, `/?u=<handle>`, titles and descriptions, canonical, Open Graph and JSON-LD, the `/api/check` contract, keyboard and screen-reader behaviour.
