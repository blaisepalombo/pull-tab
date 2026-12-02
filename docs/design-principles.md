# Design principles

The standard every screen is judged against. The design critic agent cites these by number.

## The idea
**The app is quiet; the cans are loud.** Energy drink cans are already neon and aggressive. The app frames them like a display case: restrained, precise and confident. Color comes from the cans, not from the interface.

## Principles
1. **One accent, used rarely.** The interface is neutral. The single accent color appears only at moments that matter: "In your collection" on a drink page, a completed set, the main action on a screen. If the accent shows up more than twice on one screen, something is wrong.
2. **Can-tinted surfaces.** A drink's own extracted colors tint its detail page and its reveal. This gives variety without inventing new colors.
3. **Type carries the hierarchy.** Use size, weight and case to show what matters, not boxes, shadows or color. One UI typeface plus one monospace face for data (catalog numbers, mg, g, ml, dates). Numbers always use fixed-width digits.
4. **Precision over decoration.** One corner radius family, an 8pt spacing grid, thin hairline dividers. No drop shadows on cards. Alignment is exact.
5. **Empty is beautiful.** A can you haven't found yet is a dashed outline on a blank catalogue card with its number, like an empty slot in an archive drawer. It should make you want to fill it, never look broken or locked.
6. **Spend the polish on motion, quietly.** Everything is still until it matters. Adding a drink gets a light haptic tap and a short confirmation with Undo in the page's bottom bar (D-41), never a screen in the way. Everything moves quickly (under 200ms) and quietly, and reduced motion is always respected.
7. **Paper first.** The light paper theme is primary (D-14). A dark "ink" theme keeps the same hierarchy on true black with neutral greys (D-27). Both must pass WCAG AA contrast.
8. **Data is real data.** Caffeine, sugar and size are shown precisely with units, in monospace, aligned in columns. Not as chips or friendly cartoons.
9. **Honest states.** Loading, empty, offline and error states are designed, not left as defaults. Offline is a normal state, not an error (D-11).
10. **The thumb rules.** The main actions (scan, log, rate) sit in the bottom third of the screen. Tap targets are at least 44pt.

## Banned (the generic-AI look)
- Inter, Roboto or the system font as the brand face (the system font is fine for tiny legal text)
- Purple/blue/pink gradients; any gradient that isn't sampled from a can
- Glassmorphism or frosted blur panels as decoration
- Soft drop shadows on cards; cards inside cards
- Emoji as icons; mixed icon sets. Use the one family: Phosphor, regular weight (D-40).
- Pill-shaped chips for everything; rainbow-colored tags
- Centered-everything layouts and hero illustrations of people
- Confetti, trophies, fire or lightning icons, "🔥 streak"
- More than one accent color, or the accent used as a background fill on big areas
- Lorem ipsum, real brand names or logos in mockups (use invented drinks)
- Game vocabulary: catch, caught, capture, trainer, dex (see D-16)
- Cute feature names ("your wall," "vault," "stash") and hype copy ("Epic find!", exclamation marks). Screens are Collection, Scan, Feed, Profile (D-18)
- Default component-library styling of any kind

## Direction: Archive (D-14)
Your collection is a catalogue of specimen cards. It's cool paper, ink and narrow uppercase headings, with every number in monospace. A quiet green is the only accent, used for "In your collection". Source mockup: `design/canvas/project/Archive.dc.html`.

### Signature elements
- **Specimen card:** a 1px hairline border, 2px radius, `No.0412` across the top, a hairline above the name. No rarity letter (D-33).
- **Not-yet-found card:** no fill, a dashed can outline, "Not yet found" in muted text.
- **In your collection:** one quiet line on the drink page: a check icon and "In your collection since 28 Nov 2026" in `logged` green. There is no stamp or box (D-36, replacing the stamp).
- **"Drinking this" and its confirmation:** the drink page's primary button (plus icon, "Drinking this") sits in a bar at the bottom, in thumb reach. A tap swaps the button for a confirmation in the same bar: a `logged` check, "New to your collection" (then "Saved"), and a plain **Undo** on the right (D-41). It's as tall as the button, in normal layout so nothing overlaps at any text size, and Undo wraps under the line when the text is large. When the size isn't known, the size chips sit below in the same panel, which stays until they're answered or skipped. Then, after about two seconds, the button returns. Nothing floats over the page.
- **Small secondary buttons:** a section action like "Rate" is a compact outlined button: an icon and a label, 44pt tall. It's never loose text.
- **Button labels:** every framed button with a word (primary, outline, compact) uses the one `buttonLabel` style: Archivo SemiBold 15, uppercase. Plain text links (Cancel, Skip) stay in `body`.
- **Tab bar:** a floating rectangle inset by the gutter, resting above the home indicator: a 1px ink border on `card`, `radius.control`, no shadow. Icons only (Phosphor `newspaper`, `barcode`, `squares-four`). Scan is the one filled button in the middle. The active side tab is ink with a 2px ink rule under its icon, and the others are muted. Tab screens scroll behind it and pad their content to clear it (D-40).
- **Ruled tables:** a 1px ink rule at the top and bottom, hairlines between rows, labels muted, values in mono.
- **Headings:** uppercase, condensed (Archivo `wdth` ~68–70%), weight 800, line-height 1, sitting on a 2px ink rule.

### Tokens
The source of truth is `packages/shared/src/tokens/`. The values below are the paper theme; the dark ink theme (black and neutral greys, D-27) lives in `color.ts`, and tests enforce AA contrast for both.
- **Color:** `background` #ECEEEA · `card` #F6F7F4 · `well` #E3E8E2 (can backdrop) · `text` #16201C (text, rules) · `textMuted` #5E6863 · `line` #C3C9C4 · `lineStrong` #7D8680 (dashed outlines, 3:1) · `logged` #386F51 ("In your collection", the only accent; ink theme #74AD87; at least 4.5:1 on card, well and background; picked by the design-critic) · `primary` / `onPrimary` (button)
- **Type:** `display`: Archivo 800, wdth 68–70%, uppercase · `ui`: Archivo 400–600, normal width · `mono`: DM Mono 400–500, tabular digits
- **Type scale:** 10 · 11 · 12 · 13 · 15 · 26 · 34 · 40
- **Space:** 4, 8, 12, 16, 20, 24, 32, 48, 64 (20 is the screen gutter)
- **Radius:** `card` 2 · `control` 4 · `full` for nothing except avatars
- **Icons:** Phosphor regular, vendored (D-40). `icon` 20 · `iconSmall` 18 · `tabIcon` newspaper 26 · squares-four 28 (equal optical area) · `tabUnderline` 24
- **Motion:** `quick` 150ms ease-out · `standard` 180ms (screen transitions) · `logConfirmation` visible 2000ms (8000ms with a screen reader), counted once any size question is settled, fading in over `quick` (no fade with reduced motion), with a light haptic on "Drinking this"
