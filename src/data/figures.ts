import type { Figure, FigureView, Pose, Scenery, V, V3 } from '@/lib/figure';

/**
 * Animated movement diagrams, by seed slug (see src/lib/figure.ts for the rig and units).
 * Each figure blends a start and an end pose. Exercises without one show their written steps
 * and the "Watch how" button instead.
 *
 * Stage 3b pilot: 15 common lifts. Stage 6b chunk 1: 20 variants of them (same rig, no rig changes).
 * No runtime imports on purpose: scripts/render-figures.mts runs this file directly with Node.
 */

const RAD = Math.PI / 180;
/** Torso length, matching LIMB.torso in the rig. */
const TORSO = 30;
const ARM = 35;
/** Half the shoulder width, matching SHOULDER_W in the rig. */
const SHOULDER = 8;

/** Shoulder position for a hip and torso lean (same maths as the rig). */
function sh(hip: V, torso: number): V {
  return [hip[0] + Math.sin(torso * RAD) * TORSO, hip[1] - Math.cos(torso * RAD) * TORSO];
}

/** A point offset from `p` by (dx, dy). */
function off(p: V, dx: number, dy: number): V {
  return [p[0] + dx, p[1] + dy];
}

/**
 * A point in the torso's own frame: `up` along the spine from the shoulder, `fwd` toward the
 * chest. Moves with the lean, so a bar on the back stays on the back.
 */
function onTorso(hip: V, torso: number, up: number, fwd: number): V {
  const s = sh(hip, torso);
  const u: V = [Math.sin(torso * RAD), -Math.cos(torso * RAD)];
  const f: V = [Math.cos(torso * RAD), Math.sin(torso * RAD)];
  return [s[0] + u[0] * up + f[0] * fwd, s[1] + u[1] * up + f[1] * fwd];
}

/** Hands hanging straight down from the shoulders, slightly in front. */
function hang(hip: V, torso: number, forward = 1.5): V {
  const s = sh(hip, torso);
  return [s[0] + forward, s[1] + ARM - 0.5];
}

const STAND_HIP: V = [58, 47.5];
const ANKLE: V = [60, 92];

/* ───────── Barbell back squat ───────── */
// Hands on the bar across the upper back, elbows down and back; knees track out over the toes.
const squatPose = (hip: V, torso: number): Pose => ({
  hip,
  torso,
  foot: [62, 92],
  footW: 7,
  kneePole: [0.35, 0, 1],
  elbowAt: onTorso(hip, torso, -13, -12.5),
  elbowW: 13,
  hand: onTorso(hip, torso, -1, -3),
  handW: 14,
});
const squatTop = squatPose(STAND_HIP, 8);
const squatBottom = squatPose([44, 73], 42);

/* ───────── Bench press (lying, head toward −x) ───────── */
// Elbows tucked about 45° from the body: they point down, out a little and toward the feet.
const benchHip: V = [72, 61];
const benchShoulder = sh(benchHip, -90); // (42, 61)
const BENCH_ELBOWS: V3 = [0.6, 0.6, 0.8];
const benchTop: Pose = {
  hip: benchHip,
  torso: -90,
  neck: 0,
  foot: [94, 92],
  footW: 13,
  hand: [benchShoulder[0] + 4, benchShoulder[1] - 32],
  handW: 12,
  elbowPole: BENCH_ELBOWS,
};
const benchBottom: Pose = { ...benchTop, hand: [benchShoulder[0] + 6, benchShoulder[1] - 8] };

/* ───────── Deadlift ───────── */
const dlHipBottom: V = [45, 65];
const deadliftBottom: Pose = { hip: dlHipBottom, torso: 62, neck: -25, foot: ANKLE, footW: 5.5, kneePole: [0.2, 0, 1], hand: [64, 86], handW: 10.5 };
const deadliftTop: Pose = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, kneePole: [0.2, 0, 1], hand: hang(STAND_HIP, 0, 3), handW: 10.5 };

/* ───────── Overhead press ───────── */
// The bar goes straight up from the front of the shoulders; the elbows start under the bar,
// a little in front and out, and finish locked out overhead.
const ohpSh = sh(STAND_HIP, 0);
const ohpStart: Pose = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, hand: off(ohpSh, 4, 1), handW: 12, elbowPole: [1, 0.7, 0.6] };
const ohpEnd: Pose = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, hand: off(ohpSh, 3, -33), handW: 12, elbowPole: [1, 0, 0.3] };

/* ───────── Barbell row ───────── */
const rowHip: V = [46, 56];
const rowStart: Pose = { hip: rowHip, torso: 68, neck: -20, foot: ANKLE, hand: hang(rowHip, 68, -1) };
const rowEnd: Pose = { ...rowStart, hand: off(sh(rowHip, 68), -10, 10) };

/* ───────── Pull-up (wide grip; elbows drive down and out) ───────── */
const BAR_Y = -8;
const PULL_GRIP = 20;
const pullHang: Pose = { hip: [58, 54], torso: -3, foot: [50, 95], footW: 3, hand: [62, BAR_Y], handW: PULL_GRIP, elbowPole: [1, 0.7, -0.3], knee: 1 };
const pullTop: Pose = { hip: [58, 30], torso: -8, foot: [49, 70], footW: 3, hand: [62, BAR_Y], handW: PULL_GRIP, elbowPole: [1, 0.7, -0.3], knee: 1 };

/* ───────── Lat pulldown (seated, cable from above; elbows down and out) ───────── */
const pdHip: V = [46, 63];
const PD_GRIP = 21;
const pdStart: Pose = { hip: pdHip, torso: -8, foot: [72, 92], footW: 6, hand: [50, 2], handW: PD_GRIP, elbowPole: [1, 0.8, -0.5] };
const pdEnd: Pose = { hip: pdHip, torso: -14, foot: [72, 92], footW: 6, hand: off(sh(pdHip, -14), 8, 4), handW: PD_GRIP, elbowPole: [0.5, 1, -0.8] };

/* ───────── Romanian deadlift ───────── */
const rdlHip: V = [40, 52];
const rdlTop: Pose = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, hand: hang(STAND_HIP, 0, 3), handW: 10 };
const rdlBottom: Pose = { hip: rdlHip, torso: 70, neck: -15, foot: ANKLE, footW: 5.5, hand: hang(rdlHip, 70, -2), handW: 10 };

/* ───────── Dumbbell curl (elbows stay at your sides) ───────── */
const curlElbow: V = off(sh(STAND_HIP, 0), 1.5, 18);
const curlBase = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, elbowAt: curlElbow, elbowW: 9.5, handW: 9.5 };
const curlStart: Pose = { ...curlBase, hand: off(curlElbow, 1.5, 17) };
const curlEnd: Pose = { ...curlBase, hand: off(curlElbow, 9, -14) };

/* ───────── Triceps pushdown (cable from above, facing it; elbows pinned) ───────── */
const pushHip: V = [56, 47.5];
const pushElbow: V = off(sh(pushHip, 10), 2, 18);
const pushBase = { hip: pushHip, torso: 10, foot: [58, 92] as V, footW: 5.5, elbowAt: pushElbow, elbowW: 7.5, handW: 5 };
const pushStart: Pose = { ...pushBase, hand: off(pushElbow, 16, -5) };
const pushEnd: Pose = { ...pushBase, hand: off(pushElbow, 4, 17) };

/* ───────── Leg press (45° sled) ───────── */
const lpHip: V = [42, 70];
const lpBottom: Pose = { hip: lpHip, torso: -58, foot: [62, 48], hand: [47, 72], toe: 45 };
const lpTop: Pose = { hip: lpHip, torso: -58, foot: [74, 37], hand: [47, 72], toe: 45 };

/* ───────── Hip thrust (upper back on a bench) ───────── */
const htBottomHip: V = [60, 83];
const htTopHip: V = [70, 59];
const htFoot: V = [80, 92];
const htBottom: Pose = { hip: htBottomHip, torso: -42, neck: 25, foot: htFoot, hand: [64, 76], elbow: -1 };
const htTop: Pose = { hip: htTopHip, torso: -93, neck: 45, foot: htFoot, hand: [69, 53], elbow: -1 };

/* ───────── Walking lunge (dumbbells) ───────── */
const lungeTopHip: V = [58, 51];
const lungeBottomHip: V = [56, 69];
const lungeTop: Pose = { hip: lungeTopHip, torso: 2, foot: [74, 92], foot2: [40, 89], footW: 5, toe2: -55, hand: hang(lungeTopHip, 2, 1), handW: 10 };
const lungeBottom: Pose = { hip: lungeBottomHip, torso: 4, foot: [74, 92], foot2: [40, 89], footW: 5, toe2: -55, hand: hang(lungeBottomHip, 4, 1), handW: 10 };

/* ───────── Lateral raise (front view; arms almost straight, swinging out to shoulder height) ───────── */
const latSh = sh(STAND_HIP, 0);
const latBase = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, elbowPole: [0, -0.3, -1] as V3 };
const latStart: Pose = { ...latBase, hand: off(latSh, 4, 33), handW: 10 };
const latEnd: Pose = { ...latBase, hand: off(latSh, 5, 1), handW: SHOULDER + 33 };

/* ───────── Push-up (head toward +x) ───────── */
// Body straight from the toes to the shoulders; hands stay under the chest.
const puTop: Pose = { hip: [56.8, 69.2], torso: 64.1, neck: 10, foot: [16, 89], toe: -60, hand: [85, 91], elbow: 1 };
const puBottom: Pose = { hip: [60.7, 83.6], torso: 83.1, neck: 10, foot: [16, 89], toe: -60, hand: [85, 91], elbow: 1 };

/** Scenery for the front and back views is centred on the figure's midline. */
const CX = 60;
const SIDE: FigureView = { view: 'side' };
const FRONT: FigureView = { view: 'front' };

/* ═════════ Chunk 1 (stage 6b): variants of the pilots ═════════ */

/**
 * Elbow pole for a lying or inclined press, in the torso's frame: `out` from the body, `back`
 * (toward the bench) and toward the hips. For a flat bench (−90) this gives [out, back, toHips].
 */
function pressElbows(torso: number, out: number, back: number, toHips: number): V3 {
  const behind: V = [-Math.cos(torso * RAD), -Math.sin(torso * RAD)];
  const hips: V = [-Math.sin(torso * RAD), Math.cos(torso * RAD)];
  return [out, back * behind[1] + toHips * hips[1], back * behind[0] + toHips * hips[0]];
}

/** A point `d` behind the torso line (toward the bench pad). */
function behind(p: V, torso: number, d: number): V {
  return [p[0] - Math.cos(torso * RAD) * d, p[1] - Math.sin(torso * RAD) * d];
}

/** A press on a bench at `torso` (−90 flat, −60 incline, −105 decline): top over the shoulders, bottom on the chest. */
function benchPress(hip: V, torso: number, o: { foot: V; footW?: number; topUp?: number; topFwd?: number; botUp: number; botFwd: number; handW: [number, number]; elbows: V3; knee?: number }) {
  const s = sh(hip, torso);
  const base = { hip, torso, neck: 0, foot: o.foot, footW: o.footW ?? 13, elbowPole: o.elbows, knee: o.knee };
  const top: Pose = { ...base, hand: o.topUp != null ? onTorso(hip, torso, o.topUp, o.topFwd ?? 32) : [s[0] + 3, s[1] - 32], handW: o.handW[0] };
  const bottom: Pose = { ...base, hand: onTorso(hip, torso, o.botUp, o.botFwd), handW: o.handW[1] };
  return { top, bottom, shoulder: s };
}

/** Bench pad parallel to the torso, from just past the hips to past the head. */
function benchPad(hip: V, torso: number): Scenery {
  const s = sh(hip, torso);
  const u: V = [Math.sin(torso * RAD), -Math.cos(torso * RAD)];
  return { kind: 'line', a: behind(off(hip, -u[0] * 6, -u[1] * 6), torso, 5), b: behind(off(s, u[0] * 9, u[1] * 9), torso, 5) };
}

/* Incline bench (30°): bar from the upper chest to straight over the shoulders. */
const incHip: V = [68, 66];
const INC = -60;
const incBar = benchPress(incHip, INC, { foot: [90, 92], botUp: -4, botFwd: 8, handW: [12, 12], elbows: pressElbows(INC, 0.6, 0.6, 0.8) });
const incDb = benchPress(incHip, INC, { foot: [90, 92], botUp: -4, botFwd: 6, handW: [9, 14], elbows: pressElbows(INC, 0.7, 0.6, 0.6) });
const incScene: Scenery[] = [
  benchPad(incHip, INC),
  { kind: 'line', a: [58, 71], b: [78, 71] },
  { kind: 'line', a: [68, 71], b: [68, 95] },
  { kind: 'line', a: [44, 58], b: [50, 95] },
];

/* Decline bench (about 15°): feet hooked under the rollers, bar to the lower chest. */
const decHip: V = [70, 60];
const DEC = -105;
const decBar = benchPress(decHip, DEC, { foot: [91, 78], footW: 6, topUp: -9, topFwd: 33, botUp: -9, botFwd: 8, handW: [12, 12], elbows: pressElbows(DEC, 0.6, 0.6, 0.8) });
const decScene: Scenery[] = [
  benchPad(decHip, DEC),
  { kind: 'line', a: [64, 70], b: [64, 95] },
  { kind: 'line', a: [40, 77], b: [40, 95] },
  { kind: 'line', a: [80, 68], b: [94, 86] },
  { kind: 'line', a: [94, 86], b: [94, 95] },
  { kind: 'dot', c: [92, 82], r: 2.5 },
];

/* Flat bench variants. */
const flatHip = benchHip;
const flatElbows = BENCH_ELBOWS;
const dbBench = benchPress(flatHip, -90, { foot: [94, 92], botUp: -6, botFwd: 6, handW: [9, 14], elbows: pressElbows(-90, 0.7, 0.6, 0.6) });
// Smith: the bar runs on rails, so it goes straight up and down over the lower chest.
const smithBench = benchPress(flatHip, -90, { foot: [94, 92], topUp: -9, topFwd: 33, botUp: -9, botFwd: 8, handW: [12, 12], elbows: flatElbows });
// Close grip: hands about shoulder width, elbows tucked close to the sides, bar to the lower chest.
const cgBench = benchPress(flatHip, -90, { foot: [94, 92], topUp: -4, topFwd: 32.5, botUp: -9, botFwd: 8, handW: [7, 7], elbows: pressElbows(-90, 0.2, 0.6, 0.9) });
const flatScene = (): FigureView[] => [
  { view: 'side', scenery: [{ kind: 'bench', a: [30, 67], b: [84, 67] }] },
  { view: 'front', scenery: [{ kind: 'box', x: CX - 7, y: 67, w: 14, h: 28 }] },
];

/* Chin-up (underhand, shoulder width; elbows come down in front, toward the sides). */
const CHIN_GRIP = 9;
const CHIN_ELBOWS: V3 = [0.3, 0.8, 0.6];
const chinHang: Pose = { hip: [58, 54], torso: -3, foot: [50, 95], footW: 3, hand: [61, BAR_Y], handW: CHIN_GRIP, elbowPole: CHIN_ELBOWS, knee: 1 };
const chinTop: Pose = { hip: [58, 27], torso: -12, foot: [49, 68], footW: 3, hand: [61, BAR_Y], handW: CHIN_GRIP, elbowPole: CHIN_ELBOWS, knee: 1 };

/* Front squat: bar on the front of the shoulders, elbows high, torso upright. */
const frontSquatPose = (hip: V, torso: number): Pose => ({
  hip,
  torso,
  foot: [62, 92],
  footW: 7,
  kneePole: [0.35, 0, 1],
  elbowAt: onTorso(hip, torso, -1, 18),
  elbowW: 7,
  hand: onTorso(hip, torso, 6, 4),
  handW: 10,
});
const fsTop = frontSquatPose(STAND_HIP, 3);
const fsBottom = frontSquatPose([47, 75], 26);

/*
 * Goblet squat: one dumbbell held at the chest, elbows down; a little wider stance. Both hands
 * sit on the midline so the two drawn dumbbells overlap into one (an upright dumbbell or a
 * kettlebell circle at the chest is hidden behind the arms at this size).
 */
const gobletPose = (hip: V, torso: number): Pose => ({
  hip,
  torso,
  foot: [62, 92],
  footW: 9,
  kneePole: [0.45, 0, 1],
  hand: onTorso(hip, torso, -7, 9),
  handW: 0.5,
  elbowPole: [0.4, 1, 0.2],
});
const gobTop = gobletPose(STAND_HIP, 4);
const gobBottom = gobletPose([46, 76], 22);

/* Smith squat: feet a little in front of the bar, which runs straight up and down on its rails. */
const SMITH_SQ_FOOT: V = [68, 92];
const smithSqTop = { ...squatPose([60, 48.5], 4), foot: SMITH_SQ_FOOT };
const smithSqBottom = { ...squatPose([48, 74], 28), foot: SMITH_SQ_FOOT };

/* Sumo deadlift: wide stance, knees out, hands inside the knees, chest up. */
const SUMO_FOOT: V = [64, 92];
const sumoBase = { foot: SUMO_FOOT, footW: 14, kneePole: [0.8, 0, 0.6] as V3, handW: 6.5 };
const sumoBottom: Pose = { ...sumoBase, hip: [49, 72], torso: 50, neck: -25, hand: [68, 86] };
const sumoTop: Pose = { ...sumoBase, hip: [60, 49], torso: 0, hand: hang([60, 49], 0, 3) };

/* Trap bar deadlift: handles at your sides, more knee bend and a more upright back than a deadlift. */
const trapBottom: Pose = { hip: [46, 68], torso: 48, neck: -20, foot: ANKLE, footW: 5.5, kneePole: [0.2, 0, 1], hand: [64, 81], handW: 11 };
const trapTop: Pose = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, kneePole: [0.2, 0, 1], hand: hang(STAND_HIP, 0, 1.5), handW: 11 };

/* Rack pull: a deadlift from pins just below the knees. */
const RACK_Y = 70;
const rackBottom: Pose = { hip: [50, 58], torso: 45, neck: -20, foot: ANKLE, footW: 5.5, kneePole: [0.2, 0, 1], hand: [63, RACK_Y], handW: 10.5 };
const rackTop: Pose = { ...deadliftTop };

/* Good morning: bar on the back like a squat, knees soft, hips back until the back is near flat. */
const gmTop = squatPose(STAND_HIP, 0);
const gmBottom = squatPose([43, 53], 76);
const gmTopP: Pose = { ...gmTop, foot: ANKLE, footW: 5.5, kneePole: undefined };
const gmBottomP: Pose = { ...gmBottom, foot: ANKLE, footW: 5.5, kneePole: undefined, neck: -20 };

/* Barbell curl: shoulder-width underhand grip, elbows pinned at the sides. */
const bcBase = { ...curlBase, elbowW: 9, handW: 9 };
const bcStart: Pose = { ...bcBase, hand: off(curlElbow, 1.5, 17) };
const bcEnd: Pose = { ...bcBase, hand: off(curlElbow, 9, -14) };

/* Front raise: arms nearly straight, from in front of the thighs up to eye level. */
const frSh = sh(STAND_HIP, 0);
const frBase = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, handW: 9, elbowPole: [0.5, 0.7, -0.4] as V3 };
const frStart: Pose = { ...frBase, hand: off(frSh, 4, 33) };
const frEnd: Pose = { ...frBase, hand: off(frSh, 33, -8) };

/* Seated dumbbell press: upright bench, from about ear level to straight overhead. */
const sdpHip: V = [56, 66];
const SDP_TORSO = -5;
const sdpSh = sh(sdpHip, SDP_TORSO);
const sdpBase = { hip: sdpHip, torso: SDP_TORSO, foot: [76, 92] as V, footW: 9, elbowPole: [1, 0.6, 0] as V3 };
const sdpStart: Pose = { ...sdpBase, hand: off(sdpSh, 1.5, -5), handW: 17 };
const sdpEnd: Pose = { ...sdpBase, hand: off(sdpSh, 1.5, -33), handW: 9 };

/* Bulgarian split squat: back foot laces-down on a bench, front foot planted; dumbbells at the sides. */
const BSS_FRONT: V = [72, 92];
const BSS_BACK: V = [32, 72];
const bssBase = { foot: BSS_FRONT, foot2: BSS_BACK, footW: 5, toe2: -165 };
const bssTop: Pose = { ...bssBase, hip: [57, 50], torso: 3, hand: hang([57, 50], 3, 1), handW: 10 };
const bssBottom: Pose = { ...bssBase, hip: [53, 70], torso: 8, hand: hang([53, 70], 8, 1), handW: 10 };

/* Single-leg RDL: standing on the far leg, the near leg floats back in line with the body; dumbbell in the near hand. */
const SLR_END_TORSO = 80;
const slrEndHip: V = [42, 50];
const slrDir: V = [Math.sin(SLR_END_TORSO * RAD), -Math.cos(SLR_END_TORSO * RAD)];
// The free foot starts just behind, sits a little out of reach and swings around the hip
// (legArc), so the leg stays straight all the way back instead of folding halfway.
const slrStart: Pose = { hip: STAND_HIP, torso: 0, foot: [46, 92], foot2: ANKLE, footW: 4.5, knee: 1, hand: hang(STAND_HIP, 0, 2), handW: 9 };
const slrEnd: Pose = {
  hip: slrEndHip,
  torso: SLR_END_TORSO,
  neck: -15,
  foot: off(slrEndHip, -slrDir[0] * 50, -slrDir[1] * 50),
  foot2: ANKLE,
  footW: 4.5,
  toe: -100,
  toe2: 0,
  knee: 1,
  knee2: -1,
  hand: hang(slrEndHip, SLR_END_TORSO, -2),
  hand2: hang(slrEndHip, SLR_END_TORSO, -2),
  handW: 9,
};
const slrStartP: Pose = { ...slrStart, hand2: slrStart.hand, toe2: 0, knee2: -1 };

export const FIGURES: Record<string, Figure> = {
  'back-squat': { start: squatTop, end: squatBottom, prop: 'barbell', loadAt: 'shoulder', tempo: 1.4, views: [SIDE, FRONT] },
  'barbell-bench-press': {
    start: benchTop,
    end: benchBottom,
    prop: 'barbell',
    views: [
      { view: 'side', scenery: [{ kind: 'bench', a: [30, 67], b: [84, 67] }] },
      // From the feet end: shows how far the elbows sit from the body.
      { view: 'front', scenery: [{ kind: 'box', x: CX - 7, y: 67, w: 14, h: 28 }] },
    ],
  },
  deadlift: { start: deadliftBottom, end: deadliftTop, prop: 'barbell', tempo: 1.4, views: [SIDE, FRONT] },
  'overhead-press': { start: ohpStart, end: ohpEnd, prop: 'barbell', views: [FRONT, SIDE] },
  'barbell-row': { start: rowStart, end: rowEnd, prop: 'barbell', tempo: 1.1, views: [SIDE] },
  'pull-up': {
    start: pullHang,
    end: pullTop,
    prop: 'none',
    ground: false,
    views: [
      { view: 'back', scenery: [{ kind: 'line', a: [CX - 32, BAR_Y], b: [CX + 32, BAR_Y] }] },
      { view: 'side', scenery: [{ kind: 'dot', c: [62, BAR_Y], r: 2.2 }] },
    ],
  },
  'lat-pulldown': {
    start: pdStart,
    end: pdEnd,
    prop: 'bar',
    views: [
      {
        view: 'back',
        cable: [CX, -18],
        scenery: [
          { kind: 'box', x: CX - 12, y: 66, w: 24, h: 29 },
          { kind: 'dot', c: [CX, -18], r: 2.5 },
        ],
      },
      {
        view: 'side',
        cable: [50, -18],
        scenery: [
          { kind: 'box', x: 32, y: 66, w: 24, h: 29 },
          { kind: 'dot', c: [50, -18], r: 2.5 },
          { kind: 'dot', c: [66, 57], r: 3 },
        ],
      },
    ],
  },
  'romanian-deadlift': { start: rdlTop, end: rdlBottom, prop: 'barbell', tempo: 1.5, views: [SIDE, FRONT] },
  'dumbbell-curl': { start: curlStart, end: curlEnd, prop: 'dumbbell', tempo: 1.1, views: [SIDE, FRONT] },
  'tricep-pushdown': {
    start: pushStart,
    end: pushEnd,
    prop: 'bar',
    tempo: 1.1,
    views: [
      { view: 'side', cable: [84, -12], scenery: [{ kind: 'dot', c: [84, -12], r: 2.5 }, { kind: 'line', a: [90, -18], b: [90, 95] }] },
      { view: 'front', cable: [CX, -12], scenery: [{ kind: 'dot', c: [CX, -12], r: 2.5 }] },
    ],
  },
  'leg-press': {
    start: lpTop,
    end: lpBottom,
    prop: 'platform',
    loadAt: 'foot',
    views: [
      {
        view: 'side',
        scenery: [
          { kind: 'bench', a: [14, 58], b: [41, 75], legs: false },
          { kind: 'line', a: [41, 75], b: [52, 75] },
          { kind: 'line', a: [44, 75], b: [44, 95] },
          { kind: 'line', a: [66, 58], b: [98, 26] },
          { kind: 'line', a: [80, 44], b: [80, 95] },
        ],
      },
    ],
  },
  'hip-thrust': {
    start: htBottom,
    end: htTop,
    prop: 'barbell',
    loadAt: 'hip',
    views: [{ view: 'side', scenery: [{ kind: 'box', x: 18, y: 61, w: 22, h: 34 }] }],
  },
  'walking-lunge': { start: lungeTop, end: lungeBottom, prop: 'dumbbell', tempo: 1.3, views: [SIDE, FRONT] },
  // Side-on, a lateral raise is just the arm getting shorter, so it's front only.
  'lateral-raise': { start: latStart, end: latEnd, prop: 'dumbbell', tempo: 1.2, arc: true, views: [FRONT] },
  'push-up': { start: puTop, end: puBottom, prop: 'none', tempo: 1.1, views: [SIDE] },

  // ───── Chunk 1 (stage 6b) ─────
  'incline-barbell-bench-press': {
    start: incBar.top,
    end: incBar.bottom,
    prop: 'barbell',
    views: [
      { view: 'side', scenery: incScene },
      { view: 'front', scenery: [{ kind: 'box', x: CX - 7, y: 71, w: 14, h: 24 }] },
    ],
  },
  'incline-dumbbell-press': {
    start: incDb.top,
    end: incDb.bottom,
    prop: 'dumbbell',
    views: [
      { view: 'side', scenery: incScene },
      { view: 'front', scenery: [{ kind: 'box', x: CX - 7, y: 71, w: 14, h: 24 }] },
    ],
  },
  'decline-bench-press': {
    start: decBar.top,
    end: decBar.bottom,
    prop: 'barbell',
    views: [
      // Front-on, the raised legs hide the body, so it's side only.
      { view: 'side', scenery: decScene },
    ],
  },
  'dumbbell-bench-press': { start: dbBench.top, end: dbBench.bottom, prop: 'dumbbell', views: flatScene() },
  'smith-bench-press': {
    start: smithBench.top,
    end: smithBench.bottom,
    prop: 'barbell',
    views: [
      { view: 'side', scenery: [{ kind: 'bench', a: [30, 67], b: [84, 67] }, { kind: 'line', a: [smithBench.top.hand[0] + 3, -2], b: [smithBench.top.hand[0] + 3, 95] }] },
      {
        view: 'front',
        scenery: [
          { kind: 'box', x: CX - 7, y: 67, w: 14, h: 28 },
          { kind: 'line', a: [CX - 31, -2], b: [CX - 31, 95] },
          { kind: 'line', a: [CX + 31, -2], b: [CX + 31, 95] },
        ],
      },
    ],
  },
  'close-grip-bench-press': { start: cgBench.top, end: cgBench.bottom, prop: 'barbell', views: flatScene() },
  'chin-up': {
    start: chinHang,
    end: chinTop,
    prop: 'none',
    ground: false,
    views: [
      { view: 'side', scenery: [{ kind: 'dot', c: [61, BAR_Y], r: 2.2 }] },
      { view: 'front', scenery: [{ kind: 'line', a: [CX - 32, BAR_Y], b: [CX + 32, BAR_Y] }] },
    ],
  },
  'front-squat': { start: fsTop, end: fsBottom, prop: 'barbell', loadAt: 'chest', tempo: 1.4, views: [SIDE, FRONT] },
  'goblet-squat': { start: gobTop, end: gobBottom, prop: 'dumbbell', tempo: 1.4, views: [SIDE, FRONT] },
  'smith-squat': {
    start: smithSqTop,
    end: smithSqBottom,
    prop: 'barbell',
    loadAt: 'shoulder',
    tempo: 1.4,
    views: [
      { view: 'side', scenery: [{ kind: 'line', a: [59.5, -6], b: [59.5, 95] }] },
      { view: 'front', scenery: [{ kind: 'line', a: [CX - 31, -6], b: [CX - 31, 95] }, { kind: 'line', a: [CX + 31, -6], b: [CX + 31, 95] }] },
    ],
  },
  'sumo-deadlift': { start: sumoBottom, end: sumoTop, prop: 'barbell', tempo: 1.4, views: [FRONT, SIDE] },
  'trap-bar-deadlift': { start: trapBottom, end: trapTop, prop: 'barbell', tempo: 1.4, views: [SIDE, FRONT] },
  'rack-pull': {
    start: rackBottom,
    end: rackTop,
    prop: 'barbell',
    tempo: 1.3,
    views: [
      { view: 'side', scenery: [{ kind: 'line', a: [76, 4], b: [76, 95] }, { kind: 'line', a: [50, RACK_Y + 2], b: [76, RACK_Y + 2] }] },
      {
        view: 'front',
        scenery: [
          { kind: 'line', a: [CX - 21, 4], b: [CX - 21, 95] },
          { kind: 'line', a: [CX + 21, 4], b: [CX + 21, 95] },
          { kind: 'dot', c: [CX - 21, RACK_Y + 2], r: 1.8 },
          { kind: 'dot', c: [CX + 21, RACK_Y + 2], r: 1.8 },
        ],
      },
    ],
  },
  'good-morning': { start: gmTopP, end: gmBottomP, prop: 'barbell', loadAt: 'shoulder', tempo: 1.5, views: [SIDE] },
  'barbell-curl': { start: bcStart, end: bcEnd, prop: 'barbell', tempo: 1.1, views: [SIDE, FRONT] },
  // Palms in: from the front the dumbbells stand upright instead of spanning across.
  'hammer-curl': { start: curlStart, end: curlEnd, prop: 'dumbbell', grip: 'neutral', tempo: 1.1, views: [SIDE, FRONT] },
  'front-raise': { start: frStart, end: frEnd, prop: 'dumbbell', tempo: 1.2, arc: true, views: [SIDE] },
  'seated-dumbbell-press': {
    start: sdpStart,
    end: sdpEnd,
    prop: 'dumbbell',
    views: [
      { view: 'front', scenery: [{ kind: 'box', x: CX - 10, y: 71, w: 20, h: 24 }] },
      {
        view: 'side',
        scenery: [
          { kind: 'bench', a: [44, 71], b: [64, 71] },
          { kind: 'line', a: behind(sdpHip, SDP_TORSO, 5), b: behind(off(sdpSh, -0.8, -8), SDP_TORSO, 5) },
        ],
      },
    ],
  },
  'bulgarian-split-squat': {
    start: bssTop,
    end: bssBottom,
    prop: 'dumbbell',
    tempo: 1.3,
    views: [{ view: 'side', scenery: [{ kind: 'box', x: 18, y: 76, w: 22, h: 19 }] }],
  },
  'single-leg-rdl': { start: slrStartP, end: slrEnd, prop: 'dumbbell', legArc: true, tempo: 1.6, views: [SIDE] },
};

/** Every exercise that has a figure. */
export const PILOT_FIGURES = Object.keys(FIGURES);

export function figureFor(exerciseId: string): Figure | null {
  if (!exerciseId.startsWith('seed:')) return null;
  return FIGURES[exerciseId.slice('seed:'.length)] ?? null;
}
