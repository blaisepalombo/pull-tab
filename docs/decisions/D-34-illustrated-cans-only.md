# D-34: Illustrated cans only, for now
**Status:** Accepted, 2026-11-27 (owner). Supersedes the photo-upgrade path in D-10.

**Decision:**
- Pull Tab shows only the illustrated can (template shape, colors, name), in the Collection grid and on drink pages. Catalog photos from Open Food Facts are not shown, even ones that pass the quality gate.
- The image pipeline (`pipeline/src/images/`: download, IS-Net cutout, quality gate) stays as infrastructure. Its job now is to give each illustrated can its real colors, sampled from the can region of that drink's own photo (#28).
- Nothing is uploaded to R2 for display, and processed images aren't wired into the catalog load or the app. The upload script stays in the repo, unused, behind its owner-approval guard.

**Why:** Even after the gate, about 40% of OFF front photos pass, and the ones that do vary in light, angle and finish. A grid of mixed photos and drawings looks inconsistent. Drawn cans with each can's real colors match the drinks and keep every card consistent (the reason behind D-10).

**Later:** Real photos may come back as "a photo of this can" on the drink page, from the owner, the brand or approved user photos (D-08), with the same provenance rules (D-07). That would be a new decision.
