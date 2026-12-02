# D-40: A floating, icon-only tab bar; Phosphor is the one icon family
**Status:** Accepted, 2026-11-30. The owner chose this after testing on an iPhone and comparing mockups. It updates the look of D-29 only. The tabs, their order and the Profile avatar stay as D-29 says.

**Decision:**
- **The bar floats.** It's a rectangle inset `space.gutter` from both sides, resting on the home indicator's inset (at least `space.md` above the edge). It has a 1px ink (`text`) border on `card`, the `radius.control` corners, and no shadow. Tab screens scroll behind it.
- **Icons only, no words.** Feed is Phosphor `newspaper` (left), Scan is `barcode` inside the filled Scan button (center), and Collection is `squares-four` (right). Each tab still has its screen name as its accessibility label, role `tab` and a selected state.
- **The active side tab** is ink with a 2px (`stroke.rule`) ink underline under the icon. Inactive tabs are `textMuted`. Scan has no underline, because the filled button already marks it.
- **Phosphor, regular weight, is the one icon family** for the whole app. The paths are vendored in `apps/mobile/src/ui/icons/phosphorPaths.ts` from `@phosphor-icons/core@2.1.1`, with the MIT notice next to them (`LICENSE-Phosphor.txt`) and a credit in About & credits. To add a glyph, copy its path from the same package version.
- **Sizes:**
  - `size.icon`: 20, the standard.
  - `size.iconSmall`: 18.
  - `size.tabIcon` (new): Feed's `newspaper` at 26 and Collection's `squares-four` at 28. That's "a smidge bigger" than standard, so the side tabs hold their own next to the filled button. The two sizes differ because newspaper is wide and squares-four is square, so at one size squares-four looks a step smaller. At 26 and 28 their outlines cover the same area. The design-critic picked these by eye against 24, 26 and 28.
  - `size.tabUnderline` (new): 24. The active rule has a fixed width, centered at the foot of the icon box, so it matches both glyphs. Each glyph's own space leaves about 4pt between ink and rule.
  - `size.scanButtonWidth` (new): 72. The button has no word now, so it needs a fixed width.
  - `size.tabBar`: 64, the bar's outer height.
  - `size.iconStroke` is removed, because Phosphor regular draws its line as part of the glyph.

**Why:**
- The text labels FEED and COLLECTION differ so much in length that the bar read lopsided around a centered Scan.
- Icons of equal width balance Scan exactly.
- Floating the bar gives it an edge of its own without a shadow (banned).
- One established icon family keeps every icon consistent, instead of hand-drawing each new one.

**Rejected:**
- The `phosphor-react-native` package. It's a large dependency that pulls in every icon in every weight, and it would need a Jest transform exception. Ten vendored paths are about 3 KB.
- `useBottomTabBarHeight()` for the clearance. With a custom bar it returns the default bar's estimated height, which is wrong.

**Follows from this:**
- Tab screens pad their scrolling content with `useTabBarClearance()` (`src/ui/tabBarLayout.ts`), which is worked out from the safe-area inset, so there's no layout pass and no first-frame jump. `Screen` is unchanged, because pushed and modal screens have no tab bar.
- Phosphor carets have side space built in, so the Back caret and the link-row chevrons are pulled out by `space.xxs` so their ink lines up with the gutter and the hairline's edge.
- D-25's row "Scan button label → `buttonLabel`" no longer applies. The tab bar has no text.
