/**
 * Local HTML review sheet: the original photo next to the processed card image, with the gate
 * result and reason. The owner checks it for consistency before anything is uploaded (#7).
 * This is an internal review page, not app UI.
 */
import { REASON_TEXT } from './gate';
import { summarize, type ImageEntry, type ImageManifest } from './manifest';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface SheetPaths {
  /** Relative path from the sheet to the cached original for an entry. */
  original: (e: ImageEntry) => string;
  /** Relative path from the sheet to the processed image for an entry. */
  processed: (e: ImageEntry) => string | null;
}

function row(e: ImageEntry, names: Map<string, string>, paths: SheetPaths): string {
  const processed = paths.processed(e);
  const verdict =
    e.status === 'passed'
      ? `<b class="pass">Pass</b> · quality ${e.quality.toFixed(2)}`
      : e.status === 'error'
        ? `<b class="fail">Error</b>: ${esc(e.error ?? 'unknown')}`
        : `<b class="fail">Rejected</b>: ${e.reasons.map((r) => esc(REASON_TEXT[r])).join('; ')}`;
  return `<tr class="${e.status}">
  <td><div class="name">${esc(names.get(e.drinkKey) ?? e.drinkKey)}</div><div class="meta">${verdict}</div>
    ${e.metrics ? `<div class="meta">${esc(Object.entries(e.metrics).map(([k, v]) => `${k} ${v}`).join(' · '))}</div>` : ''}
    <div class="meta">Photo: ${esc(e.author)} · ${esc(e.license)} · <a href="${esc(e.sourceUrl)}">Open Food Facts</a></div></td>
  <td><img loading="lazy" src="${esc(paths.original(e))}" alt="Original photo"></td>
  <td class="card">${processed ? `<img loading="lazy" src="${esc(processed)}" alt="Processed card image">` : '—'}</td>
</tr>`;
}

export function renderContactSheet(manifest: ImageManifest, names: Map<string, string>, paths: SheetPaths): string {
  const s = summarize(manifest);
  const rate = s.total === 0 ? 0 : Math.round((s.passed / s.total) * 1000) / 10;
  const reasons = Object.entries(s.byReason)
    .sort((a, b) => b[1] - a[1])
    .map(([r, n]) => `<li>${n} · ${esc(REASON_TEXT[r as keyof typeof REASON_TEXT] ?? r)}</li>`)
    .join('');
  const entries = Object.values(manifest.entries).sort((a, b) => a.status.localeCompare(b.status) || a.drinkKey.localeCompare(b.drinkKey));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Image review (${esc(manifest.region)})</title>
<style>
  body { font: 14px/1.4 system-ui, sans-serif; margin: 24px; color: #1f1f1f; }
  table { border-collapse: collapse; width: 100%; }
  td { border-top: 1px solid #ddd; padding: 8px; vertical-align: top; }
  td img { max-height: 240px; max-width: 240px; }
  td.card img { background: repeating-conic-gradient(#e6e6e6 0 25%, #fff 0 50%) 0 0 / 16px 16px; }
  .name { font-weight: 600; } .meta { color: #555; font-size: 12px; }
  .pass { color: #2e6b2e; } .fail { color: #9b2c2c; }
  nav label { margin-right: 12px; }
</style></head><body>
<h1>Image review: ${esc(manifest.region)} catalog</h1>
<p>${s.total} drinks with an Open Food Facts front photo. <b>${s.passed} passed (${rate}%)</b>, ${s.rejected} rejected, ${s.errors} errors.
Template ${manifest.template.width}×${manifest.template.height}, can height ${manifest.template.canHeight} px. Background removal: ${esc(manifest.model)}.</p>
<details><summary>Rejection reasons (a photo can have several)</summary><ul>${reasons}</ul></details>
<nav><label><input type="checkbox" data-s="passed" checked> Passed</label><label><input type="checkbox" data-s="rejected" checked> Rejected</label><label><input type="checkbox" data-s="error" checked> Errors</label></nav>
<table><tbody>
${entries.map((e) => row(e, names, paths)).join('\n')}
</tbody></table>
<script>
  for (const box of document.querySelectorAll('nav input')) box.addEventListener('change', () => {
    for (const tr of document.querySelectorAll('tr.' + box.dataset.s)) tr.hidden = !box.checked;
  });
</script>
</body></html>
`;
}
