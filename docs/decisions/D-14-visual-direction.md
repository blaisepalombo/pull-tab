# D-14: Visual direction: Archive
**Status:** Accepted, 2026-11-23

**Decision:** Direction **B, Archive**. The collection is a catalogue of specimen cards: cool paper, ink, narrow uppercase display type, monospace data, and a cobalt ink stamp as the one accent. Mockups are on the design canvas (https://claude.ai/artifact/LYKiFWtDmmmCT8AkPmPjh1, source in `design/canvas/project/Archive.dc.html`). Directions A (Gallery) and C (Cooler) were not chosen.

**Why:** It looked the most distinctive and the least like a typical app. It also fits the collecting idea without borrowing from any game: you're building a personal archive of every can you've tried.

**Follows from this:**
- **Light paper is the primary theme.** A dark "ink" theme is derived from it, not the other way around (this updates principle 7 in `design-principles.md`).
- The stamp is the signature moment: it lands on the drink card when you log a can (D-16).
- **Update, 2026-11-28 (D-36):** the stamp and the full-screen "added" moment are gone. An Add shows a short toast, and the drink page shows one quiet line in the `logged` green, "In your collection since …". The one accent is that green. See `design-principles.md` → Signature elements.
- Tokens are recorded in `design-principles.md` → Direction, and get built into `packages/shared/tokens`.
