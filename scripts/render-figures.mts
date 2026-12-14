/**
 * Dumps every exercise figure (start, middle, end) from each of its camera angles as JSON path data, for a quick visual check
 * without building the app. Usage:
 *   node --experimental-strip-types scripts/render-figures.mts out.json
 * then render it with scripts/render_figures.py.
 */
import { writeFileSync } from 'node:fs';

import { FIGURES } from '../src/data/figures.ts';
import { drawFigure, drawScenery, figureBounds } from '../src/lib/figure.ts';

const out: Record<string, unknown> = {};
for (const [slug, fig] of Object.entries(FIGURES)) {
  // One row per camera angle, keyed "slug:view".
  for (const view of fig.views) {
    out[`${slug}:${view.view}`] = {
      bounds: figureBounds(fig, view),
      ground: fig.ground !== false,
      scenery: drawScenery(view),
      frames: [0, 0.5, 1].map((t) => drawFigure(fig, view, t)),
    };
  }
}
writeFileSync(process.argv[2] ?? 'figures.json', JSON.stringify(out));
console.log(`wrote ${Object.keys(out).length} figure views`);
