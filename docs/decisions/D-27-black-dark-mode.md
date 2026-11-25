# D-27: Dark mode is true black with neutral greys
**Status:** Accepted, 2026-11-25. Refines D-14 (the light paper theme is unchanged).

**Decision:** The dark "ink" theme uses a black background (`#000000`) and neutral greys for cards, wells, lines and text. The only color in it is the cobalt stamp. The light paper theme stays exactly as approved in the Archive mockup (`#ECEEEA` paper with its cool cast).

**Why:** The first ink theme was derived from the paper colors and kept their green tint (`#111715` background). The owner wants dark mode to be plain black. The mockup only drew light screens, so no approved design is changed.

**Follows from this:** `packages/shared/src/tokens/color.ts` holds the values, and a token test checks that every ink color except the stamp is a neutral grey. Both themes still have to pass the WCAG AA tests.
