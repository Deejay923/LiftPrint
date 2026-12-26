import { FIGURES, figureFor } from '@/data/figures';
import { SEED_EXERCISES, seedExerciseId } from '@/data/exercises';

import { blendPose, drawFigure, ease, figureBounds, GROUND_Y, LIMB, loadPoint3, poseAt, project, solveJoint, solveJoint3, solve3D, type V, type V3 } from '../figure';

const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dist3 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const PLATE_R = 9;

describe('figure rig', () => {
  it('solves a joint at the right lengths, on the chosen side', () => {
    const a: V = [0, 0];
    const b: V = [0, 40];
    const fwd = solveJoint(a, b, 23, 22, -1);
    const back = solveJoint(a, b, 23, 22, 1);
    expect(dist(a, fwd)).toBeCloseTo(23, 5);
    expect(dist(fwd, b)).toBeCloseTo(22, 5);
    expect(fwd[0]).toBeGreaterThan(0); // in front (+x)
    expect(back[0]).toBeLessThan(0);
  });

  it('solves a 3D joint toward its pole', () => {
    const a: V3 = [0, 0, 0];
    const b: V3 = [0, 30, 0];
    const out = solveJoint3(a, b, 18, 17, [1, 0, 0]);
    expect(dist3(a, out)).toBeCloseTo(18, 5);
    expect(dist3(out, b)).toBeCloseTo(17, 5);
    expect(out[0]).toBeGreaterThan(0);
    expect(out[2]).toBeCloseTo(0, 5);
  });

  it('straightens toward a target that is out of reach', () => {
    const j = solveJoint([0, 0], [100, 0], 10, 10, 1);
    expect(j[0]).toBeCloseTo(10, 1);
    expect(Math.abs(j[1])).toBeLessThan(0.5);
  });

  it('eases in and out and clamps', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBe(1);
  });
});

describe('exercise figures', () => {
  const slugs = new Set(SEED_EXERCISES.map((e) => e.slug));

  const views = Object.entries(FIGURES).flatMap(([slug, fig]) => fig.views.map((v) => [`${slug}:${v.view}`, slug, v] as const));

  it.each(Object.keys(FIGURES))('%s belongs to a seed exercise and has distinct views', (slug) => {
    expect(slugs.has(slug)).toBe(true);
    const names = FIGURES[slug].views.map((v) => v.view);
    expect(names.length).toBeGreaterThan(0);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(views)('%s draws cleanly', (_name, slug, view) => {
    const fig = FIGURES[slug];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const paths = drawFigure(fig, view, t);
      for (const d of Object.values(paths)) expect(d).not.toMatch(/NaN|Infinity/);
      expect(paths.near.length).toBeGreaterThan(10);
    }
    const [, , w, h] = figureBounds(fig, view);
    expect(w / h).toBeCloseTo(1.2, 5);
  });

  it.each(Object.keys(FIGURES))('%s keeps its limbs the same length all the way through', (slug) => {
    const fig = FIGURES[slug];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { j } = poseAt(fig, t);
      for (const s of [j.near, j.far]) {
        expect(dist3(s.hip, s.knee)).toBeCloseTo(LIMB.thigh, 3);
        expect(dist3(s.knee, s.ankle)).toBeCloseTo(LIMB.shin, 3);
        expect(dist3(s.shoulder, s.elbow)).toBeCloseTo(LIMB.upperArm, 3);
        expect(dist3(s.elbow, s.hand)).toBeCloseTo(LIMB.forearm, 3);
      }
    }
  });

  it.each(Object.keys(FIGURES).filter((s) => FIGURES[s].ground !== false))('%s keeps a planted foot planted', (slug) => {
    const fig = FIGURES[slug];
    // Feet that don't move between the poses must not slide while the rest of the body moves.
    if (fig.start.foot[0] !== fig.end.foot[0] || fig.start.foot[1] !== fig.end.foot[1]) return;
    // A changing stance width moves the feet on purpose (hip abduction, adduction).
    if ((fig.start.footW ?? 0) !== (fig.end.footW ?? 0)) return;
    const a = solve3D(fig.start).near.ankle;
    for (const t of [0.3, 0.6, 1]) {
      const b = solve3D(blendPose(fig.start, fig.end, t, fig.arc, fig.legArc)).near.ankle;
      expect(dist3(a, b)).toBeLessThan(1.5);
    }
  });

  it('keeps a raised arm almost straight all the way up (lateral raise)', () => {
    const fig = FIGURES['lateral-raise'];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { j } = poseAt(fig, t);
      // Shoulder to hand within 2 units of a fully straight arm.
      expect(dist3(j.near.shoulder, j.near.hand)).toBeGreaterThan(LIMB.upperArm + LIMB.forearm - 2);
    }
  });

  it('presses the bar straight up (overhead press, side view)', () => {
    const fig = FIGURES['overhead-press'];
    const xs = [0, 0.25, 0.5, 0.75, 1].map((t) => project(poseAt(fig, t).j.near.hand, 'side')[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1.5);
  });

  it('points the elbows down and out at the top of a pull-up', () => {
    const { j } = poseAt(FIGURES['pull-up'], 1);
    expect(j.near.elbow[0]).toBeGreaterThan(j.near.shoulder[0]); // out
    expect(j.near.elbow[1]).toBeGreaterThan(j.near.hand[1]); // below the hands
  });

  it('keeps the free leg straight all the way back (single-leg RDL)', () => {
    const fig = FIGURES['single-leg-rdl'];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { j } = poseAt(fig, t, 'side');
      // A straight leg: hip to ankle is nearly thigh + shin.
      expect(dist3(j.near.hip, j.near.ankle)).toBeGreaterThan(LIMB.thigh + LIMB.shin - 1);
    }
  });

  it('draws hammer-curl dumbbells upright from the front', () => {
    const fig = FIGURES['hammer-curl'];
    const circles = (d: string) => [...d.matchAll(/M([-\d.]+),([-\d.]+) a/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const [a, b] = circles(drawFigure(fig, { view: 'front' }, 0).propFill);
    expect(a[0]).toBeCloseTo(b[0], 5); // plates stacked: same x, different y
    expect(Math.abs(a[1] - b[1])).toBeCloseTo(8, 5);
    const [c, d] = circles(drawFigure(FIGURES['dumbbell-curl'], { view: 'front' }, 0).propFill);
    expect(c[1]).toBeCloseTo(d[1], 5); // a regular curl's plates sit side by side
  });

  it('lifts the shoulders but not the head in a shrug', () => {
    const fig = FIGURES['dumbbell-shrug'];
    const a = poseAt(fig, 0).j;
    const b = poseAt(fig, 1).j;
    expect(a.near.shoulder[1] - b.near.shoulder[1]).toBeCloseTo(3.5, 3);
    expect(b.head[1]).toBeCloseTo(a.head[1], 5);
    // The arms stay straight: the hands rise with the shoulders.
    expect(dist3(b.near.shoulder, b.near.hand)).toBeGreaterThan(LIMB.upperArm + LIMB.forearm - 1.5);
  });

  it.each(['leg-extension', 'lying-leg-curl'])('keeps the thigh still and swings only the shin (%s)', (slug) => {
    const fig = FIGURES[slug];
    const knee0 = poseAt(fig, 0).j.near.knee;
    const ankles = [0, 0.5, 1].map((t) => poseAt(fig, t).j.near.ankle);
    for (const t of [0.25, 0.5, 0.75, 1]) expect(dist3(poseAt(fig, t).j.near.knee, knee0)).toBeLessThan(1e-6);
    expect(dist3(ankles[0], ankles[2])).toBeGreaterThan(20);
  });

  it('runs one cable to each hand in a cable fly', () => {
    const fig = FIGURES['cable-fly'];
    const segs = drawFigure(fig, fig.views[0], 0).cable.match(/M/g) ?? [];
    expect(segs).toHaveLength(2);
  });

  it('keeps the free hand still and loads only the working hand (single-arm lateral raise)', () => {
    const fig = FIGURES['single-arm-lateral-raise'];
    const free = [0, 0.5, 1].map((t) => poseAt(fig, t).j.far.hand);
    expect(dist3(free[0], free[1])).toBeLessThan(0.5);
    expect(dist3(free[0], free[2])).toBeLessThan(0.5);
    const work = [0, 1].map((t) => poseAt(fig, t).j.near.hand);
    expect(work[0][1] - work[1][1]).toBeGreaterThan(25);
    // One dumbbell: two plates.
    const plates = drawFigure(fig, fig.views[0], 1).propFill.match(/M/g) ?? [];
    expect(plates).toHaveLength(2);
  });

  it('leaves every other figure unchanged by handW2 (far hand width defaults to handW)', () => {
    const p = { hip: [58, 47.5] as V, torso: 0, foot: [60, 92] as V, hand: [60, 50] as V, handW: 12 };
    expect(solve3D(p)).toEqual(solve3D({ ...p, handW2: 12 }));
  });

  it('looks figures up by exercise id', () => {
    expect(figureFor(seedExerciseId('back-squat'))).toBe(FIGURES['back-squat']);
    expect(figureFor(seedExerciseId('treadmill-run'))).toBeNull();
    expect(figureFor('custom-123')).toBeNull();
  });

  it.each(['smith-incline-press', 'smith-overhead-press', 'smith-hip-thrust'])('moves the Smith bar straight vertically (%s)', (slug) => {
    const fig = FIGURES[slug];
    const xs = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const { pose, j } = poseAt(fig, t, 'side');
      return project(loadPoint3(j, fig.loadAt ?? 'hand', pose.torso), 'side')[0];
    });
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1.5);
  });

  it.each([
    'pendulum-squat',
    'machine-lat-pulldown',
    'wide-pulldown-plate-loaded',
    'front-pulldown-plate-loaded',
    'single-arm-front-pulldown-plate-loaded',
    'plate-loaded-chest-supported-row',
    'machine-incline-press',
    'machine-chest-press',
    'plate-loaded-chest-press',
  ])('keeps the lever length nearly constant through the rep (%s)', (slug) => {
    const fig = FIGURES[slug];
    for (const view of fig.views) {
      if (!view.lever) continue;
      const lens = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const { pose, j } = poseAt(fig, t, view.view);
        const pt = project(loadPoint3(j, fig.loadAt ?? 'hand', pose.torso), view.view);
        return Math.hypot(pt[0] - view.lever![0], pt[1] - view.lever![1]);
      });
      expect(Math.max(...lens) - Math.min(...lens)).toBeLessThan(3.5);
    }
  });

  it.each(['inverted-row', 'incline-push-up'])('keeps the body straight from ankles to shoulders (%s)', (slug) => {
    const fig = FIGURES[slug];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { j } = poseAt(fig, t, 'side');
      const a = project(j.near.ankle, 'side');
      const s = project(j.near.shoulder, 'side');
      const h = project(j.hipC, 'side');
      const len = Math.hypot(s[0] - a[0], s[1] - a[1]) || 1;
      const distToLine = Math.abs((s[1] - a[1]) * h[0] - (s[0] - a[0]) * h[1] + s[0] * a[1] - s[1] * a[0]) / len;
      expect(distToLine).toBeLessThan(1.5);
    }
  });

  it('starts the Pendlay row plate on the floor', () => {
    const fig = FIGURES['pendlay-row'];
    const { pose, j } = poseAt(fig, 0, 'side');
    const plateY = project(loadPoint3(j, fig.loadAt ?? 'hand', pose.torso), 'side')[1] + PLATE_R;
    expect(Math.abs(plateY - GROUND_Y)).toBeLessThan(1.5);
  });

  it.each(['glute-bridge', 'lying-leg-raise', 'seal-row'])('keeps head, ankles and load above the floor (%s)', (slug) => {
    const fig = FIGURES[slug];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { pose, j } = poseAt(fig, t, 'side');
      const headBottom = project(j.head, 'side')[1] + LIMB.headR;
      const ankleY = project(j.near.ankle, 'side')[1];
      const loadY = project(loadPoint3(j, fig.loadAt ?? 'hand', pose.torso), 'side')[1] + (fig.prop === 'barbell' ? PLATE_R : 0);
      expect(headBottom).toBeLessThanOrEqual(GROUND_Y + 0.5);
      expect(ankleY).toBeLessThanOrEqual(GROUND_Y + 0.5);
      expect(loadY).toBeLessThanOrEqual(GROUND_Y + 0.5);
    }
  });

  it('keeps the seal-row knees above the bench pad', () => {
    const fig = FIGURES['seal-row'];
    const benchY = 53;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { j } = poseAt(fig, t, 'side');
      expect(project(j.near.knee, 'side')[1]).toBeLessThanOrEqual(benchY);
    }
  });

  it('sweeps high-to-low cable fly down and low-to-high up relative to the shoulders', () => {
    const htl = poseAt(FIGURES['high-to-low-cable-fly'], 1).j;
    expect(htl.near.hand[1]).toBeGreaterThan(htl.near.shoulder[1] + 15);
    const lth = poseAt(FIGURES['low-to-high-cable-fly'], 1).j;
    expect(lth.near.hand[1]).toBeLessThan(lth.near.shoulder[1] - 1);
  });

  it('spreads the rope hands wider at the bottom of a rope pushdown', () => {
    const start = poseAt(FIGURES['rope-pushdown'], 0).j;
    const end = poseAt(FIGURES['rope-pushdown'], 1).j;
    expect(end.near.hand[0] - end.far.hand[0]).toBeGreaterThan(start.near.hand[0] - start.far.hand[0] + 10);
  });

  it('keeps legs straight in a lying leg raise and bends knees in a hanging knee raise', () => {
    const llr = FIGURES['lying-leg-raise'];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { j } = poseAt(llr, t, 'side');
      expect(dist3(j.near.hip, j.near.ankle)).toBeGreaterThan(LIMB.thigh + LIMB.shin - 1.5);
    }
    const hkrTop = poseAt(FIGURES['hanging-knee-raise'], 1, 'side').j;
    expect(dist3(hkrTop.near.hip, hkrTop.near.ankle)).toBeLessThan(LIMB.thigh + LIMB.shin - 10);
    expect(hkrTop.near.knee[1]).toBeLessThan(hkrTop.near.hip[1]);
  });

  it('loads only the working hand in single-arm front pulldown', () => {
    const fig = FIGURES['single-arm-front-pulldown-plate-loaded'];
    const free = [0, 0.5, 1].map((t) => poseAt(fig, t).j.far.hand);
    expect(dist3(free[0], free[1])).toBeLessThan(0.5);
    expect(dist3(free[0], free[2])).toBeLessThan(0.5);
    const back = fig.views.find((v) => v.view === 'back')!;
    const handles = drawFigure(fig, back, 1).propFill.match(/M/g) ?? [];
    expect(handles).toHaveLength(1);
  });
});
