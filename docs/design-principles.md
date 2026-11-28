# Design principles

The standard every screen is judged against. The design critic agent cites these by number.

## The idea
**The app is quiet; the cans are loud.** Energy drink cans are already neon and aggressive. The app frames them like a display case: restrained, precise and confident. Color comes from the cans, not from the interface.

## Principles
1. **One accent, used rarely.** The interface is neutral. The single accent color appears only at moments that matter: the stamp when you log a drink, a completed set, the main action on a screen. If the accent shows up more than twice on one screen, something is wrong.
2. **Can-tinted surfaces.** A drink's own extracted colors tint its detail page and its reveal. This gives variety without inventing new colors.
3. **Type carries the hierarchy.** Use size, weight and case to show what matters, not boxes, shadows or color. One UI typeface plus one monospace face for data (catalog numbers, mg, g, ml, dates). Numbers always use fixed-width digits.
4. **Precision over decoration.** One corner radius family, an 8pt spacing grid, thin hairline dividers. No drop shadows on cards. Alignment is exact.
5. **Empty is beautiful.** A can you haven't found yet is a dashed outline on a blank catalogue card with its number, like an empty slot in an archive drawer. It should make you want to fill it, never look broken or locked.
6. **Spend the polish on motion.** Everything is still until it matters. Logging a drink gets the one big moment: the card files in, a beat of stillness, then the stamp lands with a firm haptic tap. Every other screen moves quickly (under 200ms) and quietly.
7. **Paper first.** The light paper theme is primary (D-14). A dark "ink" theme keeps the same hierarchy on true black with neutral greys (D-27). Both must pass WCAG AA contrast.
8. **Data is real data.** Caffeine, sugar and size are shown precisely with units, in monospace, aligned in columns. Not as chips or friendly cartoons.
9. **Honest states.** Loading, empty, offline and error states are designed, not left as defaults. Offline is a normal state, not an error (D-11).
10. **The thumb rules.** The main actions (scan, log, rate) sit in the bottom third of the screen. Tap targets are at least 44pt.

## Banned (the generic-AI look)
- Inter, Roboto or the system font as the brand face (the system font is fine for tiny legal text)
- Purple/blue/pink gradients; any gradient that isn't sampled from a can
- Glassmorphism or frosted blur panels as decoration
- Soft drop shadows on cards; cards inside cards
- Emoji as icons; mixed icon sets. Use one custom-drawn or single-family line set.
- Pill-shaped chips for everything; rainbow-colored tags
- Centered-everything layouts and hero illustrations of people
- Confetti, trophies, fire or lightning icons, "🔥 streak"
- More than one accent color, or the accent used as a background fill on big areas
- Lorem ipsum, real brand names or logos in mockups (use invented drinks)
- Game vocabulary: catch, caught, capture, trainer, dex (see D-16)
- Cute feature names ("your wall," "vault," "stash") and hype copy ("Epic find!", exclamation marks). Screens are Collection, Scan, Feed, Profile (D-18)
- Default component-library styling of any kind

## Direction: Archive (D-14)
Your collection is a catalogue of specimen cards. It's cool paper, ink and narrow uppercase headings, with every number in monospace. A quiet green is the only accent, used for the Logged mark. Source mockup: `design/canvas/project/Archive.dc.html`.

### Signature elements
- **Specimen card:** a 1px hairline border, 2px radius, `No.0412` across the top, a hairline above the name. No rarity letter (D-33).
- **Not-yet-found card:** no fill, a dashed can outline, "Not yet found" in muted text.
- **Logged mark:** straight (no rotation) and subtle. It has a hairline border and uppercase text in `logged` green on a very pale `loggedWash` fill. It says "LOGGED" plus the date and a coarse area if location is on. It appears on the drink page and in the "added to your collection" moment, and nowhere else. In the added moment it still drops in and lands with a haptic, just without the tilt. (Changed 2026-11-27 by the owner, replacing the tilted cobalt stamp.)
- **Ruled tables:** a 1px ink rule at the top and bottom, hairlines between rows, labels muted, values in mono.
- **Headings:** uppercase, condensed (Archivo `wdth` ~68–70%), weight 800, line-height 1, sitting on a 2px ink rule.

### Tokens
The source of truth is `packages/shared/src/tokens/`. The values below are the paper theme; the dark ink theme (black and neutral greys, D-27) lives in `color.ts`, and tests enforce AA contrast for both.
- **Color:** `background` #ECEEEA · `card` #F6F7F4 · `well` #E3E8E2 (can backdrop) · `text` #16201C (text, rules) · `textMuted` #5E6863 · `line` #C3C9C4 · `lineStrong` #7D8680 (dashed outlines, 3:1) · `logged` #386F51 and `loggedWash` #EAF1EC (the Logged mark, the only accent; ink theme #74AD87 on #132219; at least 4.5:1 on its wash, card and well; picked by the design-critic) · `primary` / `onPrimary` (button)
- **Type:** `display`: Archivo 800, wdth 68–70%, uppercase · `ui`: Archivo 400–600, normal width · `mono`: DM Mono 400–500, tabular digits
- **Type scale:** 10 · 11 · 12 · 13 · 15 · 26 · 34 · 40
- **Space:** 4, 8, 12, 16, 20, 24, 32, 48, 64 (20 is the screen gutter)
- **Radius:** `card` 2 · `control` 4 · `full` for nothing except avatars
- **Motion:** `quick` 150ms ease-out · `standard` 180ms (screen transitions) · `file` 600ms cubic-bezier(.2,.8,.2,1) (card enters) · `stamp` 520ms with a slight overshoot, 700ms after the card + a heavy haptic on impact
