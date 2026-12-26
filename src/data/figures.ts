import type { Figure, FigureView, Pose, Scenery, V, V3 } from '@/lib/figure';

/**
 * Animated movement diagrams, by seed slug (see src/lib/figure.ts for the rig and units).
 * Each figure blends a start and an end pose. Exercises without one show their written steps
 * and the "Watch how" button instead.
 *
 * Stage 3b pilot: 15 common lifts. Stage 6b chunk 1: 20 variants of them (same rig, no rig changes).
 * Chunk 2 (before stage 7): 20 more, mostly machines, cables and lying moves; the rig gained
 * `shrug`, `kneeAt`, a second cable and the `pad` prop for them.
 * Chunk 3 (before stage 7.5): 20 more machines, cables, bodyweight and single-leg moves; the rig
 * gained the `wheel` prop, pads on both knees from the front, and `legArc` for both legs.
 * Chunk 4: one-arm moves, plank and dead bug; the rig gained `handW2` (far hand width) and `oneHand`.
 * Chunk 5: movement variants on the existing rig (pendulum squat, plate-loaded pulldowns and
 * presses, Smith variants, rows, flies, shoulder/arm variants, bridge and leg raises).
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

/* ═════════ Chunk 2 (before stage 7): more variants, machines, cables and lying moves ═════════ */

/** A point `d` in front of the torso line (toward the chest). */
function inFront(p: V, torso: number, d: number): V {
  return behind(p, torso, -d);
}

/* Assisted pull-up: kneeling on the machine's pad, which rises with the knees and pushes them up. */
const APU_GRIP = 14;
const APU_ELBOWS: V3 = [1, 0.7, -0.3];
const apuPose = (hip: V, torso: number): Pose => ({ hip, torso, foot: off(hip, -21, 24), footW: 4, hand: [62, BAR_Y], handW: APU_GRIP, elbowPole: APU_ELBOWS });
const apuHang = apuPose([58, 54], -3);
const apuTop = apuPose([58, 30], -8);

/* Hack squat: back flat on a pad that slides down a rail at about 50°, feet on an angled platform. */
const HS_T = -38;
const hsDown: V = [Math.sin(-HS_T * RAD), Math.cos(-HS_T * RAD)];
const hsTopHip: V = [48, 50];
const hsBotHip = off(hsTopHip, hsDown[0] * 21, hsDown[1] * 21);
const HS_FOOT = off(hsTopHip, hsDown[0] * 43.5, hsDown[1] * 43.5);
const hsPose = (hip: V): Pose => ({ hip, torso: HS_T, foot: HS_FOOT, footW: 6, toe: 22, hand: onTorso(hip, HS_T, -3, 6), handW: 11, elbowPole: [0.4, 1, 0] });
const hsTop = hsPose(hsTopHip);
const hsBottom = hsPose(hsBotHip);
const hsSole = (k: number): V => off(HS_FOOT, Math.cos(22 * RAD) * k + 3 * Math.sin(22 * RAD), -Math.sin(22 * RAD) * k + 3 * Math.cos(22 * RAD));
const hsScene: Scenery[] = [
  { kind: 'line', a: behind(off(hsBotHip, hsDown[0] * 5, hsDown[1] * 5), HS_T, 5), b: behind(off(sh(hsTopHip, HS_T), -hsDown[0] * 8, -hsDown[1] * 8), HS_T, 5) },
  { kind: 'line', a: hsSole(-5), b: hsSole(11) },
  { kind: 'line', a: hsSole(3), b: [hsSole(3)[0], 95] },
  { kind: 'line', a: behind(off(hsBotHip, hsDown[0] * 5, hsDown[1] * 5), HS_T, 5), b: [behind(off(hsBotHip, hsDown[0] * 5, hsDown[1] * 5), HS_T, 5)[0], 95] },
];

/* Step-up: near foot on a knee-high box; step up and stand tall, the back foot follows up beside the box. */
const STEP_BOX = { x: 64, y: 72, w: 26, h: 23 };
const stepStart: Pose = { hip: [57, 51], torso: 12, foot: [72, STEP_BOX.y - 3], foot2: [50, 92], footW: 5, hand: hang([57, 51], 12, 1), handW: 10 };
const stepEnd: Pose = { hip: [71, 24.8], torso: 2, foot: [72, STEP_BOX.y - 3], foot2: [58, 62], footW: 5, toe2: 15, hand: hang([71, 24.8], 2, 1), handW: 10 };

/* Incline dumbbell curl: back on a 50° bench, upper arms hanging straight down behind the torso line. */
const idcHip: V = [58, 68];
const IDC = -40;
const idcSh = sh(idcHip, IDC);
const idcElbow = off(idcSh, 0.5, 18);
const idcBase = { hip: idcHip, torso: IDC, foot: [80, 92] as V, footW: 8, elbowAt: idcElbow, elbowW: 9.5, handW: 9.5 };
const idcStart: Pose = { ...idcBase, hand: off(idcElbow, 0.5, 17) };
const idcEnd: Pose = { ...idcBase, hand: off(idcElbow, 11, -13) };
const idcScene: Scenery[] = [
  { kind: 'bench', a: [48, 71], b: [68, 71] },
  { kind: 'line', a: behind(idcHip, IDC, 5), b: behind(onTorso(idcHip, IDC, 8, 0), IDC, 5) },
];

/* Preacher curl: upper arms flat on a pad sloping down and forward from the armpits. */
const pcHip: V = [48, 68];
const PC_T = 6;
const PC_PAD = 40;
const pcSh = sh(pcHip, PC_T);
const pcElbow = off(pcSh, Math.cos(PC_PAD * RAD) * 18, Math.sin(PC_PAD * RAD) * 18);
/** The pad sits just under the upper arm. */
const pcPad = (p: V): V => off(p, -Math.sin(PC_PAD * RAD) * 5, Math.cos(PC_PAD * RAD) * 5);
const pcBase = { hip: pcHip, torso: PC_T, foot: [68, 92] as V, footW: 7, elbowAt: pcElbow, elbowW: 6.5, handW: 6 };
const pcStart: Pose = { ...pcBase, hand: off(pcElbow, 11, 13) };
const pcEnd: Pose = { ...pcBase, hand: off(pcElbow, 4, -16.5) };
const pcScene: Scenery[] = [
  { kind: 'bench', a: [36, 71], b: [56, 71] },
  { kind: 'line', a: pcPad(off(pcSh, 3, 2.5)), b: pcPad(off(pcElbow, 2, 1.7)) },
  { kind: 'line', a: pcPad(pcElbow), b: [pcPad(pcElbow)[0], 95] },
];

/* T-bar row: straddling a bar anchored to the floor behind, close neutral grip, rowing the handle to the chest. */
const tbHip: V = [44, 56];
const TB_T = 45;
const tbBase = { hip: tbHip, torso: TB_T, neck: -20, foot: ANKLE, footW: 8, kneePole: [0.4, 0, 1] as V3, handW: 3 };
const tbStart: Pose = { ...tbBase, hand: hang(tbHip, TB_T, 0) };
const tbEnd: Pose = { ...tbBase, hand: onTorso(tbHip, TB_T, -10, 7), elbowPole: [0.9, -0.3, -0.6] };

/* Dumbbell shrug: straight up toward the ears; the arms stay straight and the hands rise with the shoulders. */
const SHRUG = 3.5;
const shrugBase = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, handW: 10 };
const shrugStart: Pose = { ...shrugBase, hand: hang(STAND_HIP, 0, 1.5) };
const shrugEnd: Pose = { ...shrugBase, shrug: SHRUG, hand: off(hang(STAND_HIP, 0, 1.5), 0, -SHRUG) };

/* Chest-supported row: chest on a 40° bench, dumbbells hang straight down and row toward the hips. */
const csHip: V = [44, 54];
const CS_T = 50;
const csSh = sh(csHip, CS_T);
const csBase = { hip: csHip, torso: CS_T, neck: -15, foot: [34, 92] as V, footW: 6 };
const csStart: Pose = { ...csBase, hand: hang(csHip, CS_T, 0), handW: 9 };
const csEnd: Pose = { ...csBase, hand: off(csSh, -11, 12), handW: 9, elbowPole: [0.2, -0.6, -1] };
const csPadLow = inFront(onTorso(csHip, CS_T, -26, 0), CS_T, 5);
const csScene: Scenery[] = [
  { kind: 'line', a: csPadLow, b: inFront(onTorso(csHip, CS_T, 5, 0), CS_T, 5) },
  { kind: 'line', a: off(csPadLow, 4, 3), b: [csPadLow[0] + 4, 95] },
];

/* Machine shoulder press: seated, handles from ear height to nearly straight arms; the machine arm pivots behind. */
const mspHip: V = [56, 66];
const MSP_T = -5;
const mspSh = sh(mspHip, MSP_T);
const mspBase = { hip: mspHip, torso: MSP_T, foot: [76, 92] as V, footW: 9, elbowPole: [1, 0.6, 0] as V3 };
const mspStart: Pose = { ...mspBase, hand: off(mspSh, 6, -4), handW: 16 };
const mspEnd: Pose = { ...mspBase, hand: off(mspSh, 4, -32), handW: 11 };

/* Machine chest press: seated, handles at mid-chest, pressed straight forward; the arm rises from a pivot near the floor. */
const mcpHip: V = [50, 66];
const MCP_T = -10;
const mcpSh = sh(mcpHip, MCP_T);
const MCP_Y = mcpSh[1] + 7;
const mcpBase = { hip: mcpHip, torso: MCP_T, foot: [72, 92] as V, footW: 8, elbowPole: [0.7, 0.3, -0.7] as V3 };
const mcpStart: Pose = { ...mcpBase, hand: [mcpSh[0] + 6, MCP_Y], handW: 14 };
const mcpEnd: Pose = { ...mcpBase, hand: [mcpSh[0] + 32, MCP_Y], handW: 10 };

/* Leg extension: knees at the pivot, the pad above the ankles swings up until the legs are straight. */
const leHip: V = [48, 64];
const LE_T = -8;
const leKnee = off(leHip, 23, 1);
const leBase = { hip: leHip, torso: LE_T, kneeAt: leKnee, footW: 5, hand: off(leHip, 6, 5), elbowPole: [0.5, 0.2, -1] as V3 };
const leStart: Pose = { ...leBase, foot: off(leKnee, 2, 22), toe: 0 };
const leEnd: Pose = { ...leBase, foot: off(leKnee, 22, -2), toe: 80 };

/* Lying leg curl: face down, knees just off the bench, heels curl toward the glutes against the pad. */
const llcHip: V = [48, 66];
const llcKnee = off(llcHip, -23, 0);
const llcBase = { hip: llcHip, torso: 90, neck: -15, kneeAt: llcKnee, footW: 5, hand: [86, 76] as V, handW: 9, elbowPole: [0.3, 1, -0.3] as V3 };
const llcStart: Pose = { ...llcBase, foot: off(llcKnee, -22, 1), toe: -100 };
const llcEnd: Pose = { ...llcBase, foot: off(llcKnee, 9, -20), toe: -175 };

/* Seated cable row: low seat, feet on the platform, from arms straight forward to the handle at the stomach. */
const scrHip: V = [36, 79];
const scrFoot: V = [76, 80];
const scrStart: Pose = { hip: scrHip, torso: 10, foot: scrFoot, footW: 5, hand: [73, 58], handW: 3 };
const scrEnd: Pose = { hip: scrHip, torso: -5, foot: scrFoot, footW: 5, hand: onTorso(scrHip, -5, -20, 8), handW: 3, elbowPole: [0.3, 0.3, -1] };

/* Pec deck (front view): seated, arms open wide with soft elbows, sweeping together in front of the chest. */
const pdkHip: V = [56, 66];
const pdkSh = sh(pdkHip, 0);
const pdkBase = { hip: pdkHip, torso: 0, foot: [76, 92] as V, footW: 9 };
const pdkStart: Pose = { ...pdkBase, hand: off(pdkSh, 2, 4), handW: SHOULDER + 30, elbowPole: [0, 0.4, -1] };
const pdkEnd: Pose = { ...pdkBase, hand: off(pdkSh, 30, 4), handW: 3, elbowPole: [1, 0.4, 0] };

/* Dumbbell fly: lying flat, dumbbells from over the chest out to the sides in a wide arc, elbows soft. */
const flyTop: Pose = { ...benchTop, hand: [benchShoulder[0] + 3, benchShoulder[1] - 31], handW: 5, elbowPole: [1, 0, 0.3] };
const flyBottom: Pose = { ...benchTop, hand: [benchShoulder[0] + 3, benchShoulder[1] + 2], handW: SHOULDER + 30, elbowPole: [0, 1, 0.3] };

/* Cable fly (front view): split stance between two shoulder-high pulleys, hands hug together in front of the chest. */
const cfHip: V = [56, 47.5];
const CF_T = 12;
const cfSh = sh(cfHip, CF_T);
const cfBase = { hip: cfHip, torso: CF_T, foot: [68, 92] as V, foot2: [44, 92] as V, toe2: -30, footW: 6 };
const cfStart: Pose = { ...cfBase, hand: off(cfSh, -3, 2), handW: SHOULDER + 32, elbowPole: [0, 0.5, -1] };
const cfEnd: Pose = { ...cfBase, hand: off(cfSh, 28, 10), handW: 3, elbowPole: [1, 0.5, 0] };
const CF_PULLEY_Y = cfSh[1] - 3;

/* Skull crusher: lying flat, upper arms pinned slightly back from vertical, the bar lowers to just behind the head. */
const scElbow = off(benchShoulder, -3, -17.7);
const scBase = { ...benchTop, elbowPole: undefined, elbowAt: scElbow, elbowW: 7, handW: 6 };
const scTop: Pose = { ...scBase, hand: off(scElbow, -3, -17) };
const scBottom: Pose = { ...scBase, hand: off(scElbow, -16, 4) };

/* Face pull: rope from a high pulley, pulled to the face with the hands splitting beside the ears, elbows high. */
const fpHip = STAND_HIP;
const FP_T = -4;
const fpSh = sh(fpHip, FP_T);
const FP_PULLEY: V = [100, fpSh[1] - 8];
const fpBase = { hip: fpHip, torso: FP_T, foot: ANKLE, footW: 5.5 };
const fpStart: Pose = { ...fpBase, hand: off(fpSh, 33, -5), handW: 3, elbowPole: [1, 0.3, 0] };
const fpEnd: Pose = { ...fpBase, hand: off(fpSh, 3, -9), handW: 13, elbowPole: [1, -0.2, -0.4] };

/* Straight-arm pulldown: slight hinge, arms nearly straight from head height down to the thighs. */
const sapHip: V = [54, 48.5];
const SAP_T = 18;
const sapSh = sh(sapHip, SAP_T);
const SAP_PULLEY: V = [98, -14];
const sapBase = { hip: sapHip, torso: SAP_T, foot: ANKLE, footW: 5.5, handW: 9, elbowPole: [0.6, 0, -0.8] as V3 };
const sapStart: Pose = { ...sapBase, hand: off(sapSh, 24, -21) };
const sapEnd: Pose = { ...sapBase, hand: off(sapSh, -3, 31) };

/*
 * Standing calf raise: balls of the feet on a block, shoulders under the machine's pads. The foot
 * turns about the ball of the foot, so each pose puts the ankle where that toe angle needs it.
 */
const CR_BALL: V = [67, 83];
const crAnkle = (toe: number): V => [CR_BALL[0] - Math.cos(toe * RAD) * 7, CR_BALL[1] + Math.sin(toe * RAD) * 7];
const crPose = (toe: number): Pose => {
  const ankle = crAnkle(toe);
  const hip = off(ankle, -1.3, -44.4);
  return { hip, torso: 0, foot: ankle, footW: 5.5, toe, hand: onTorso(hip, 0, -2, 5), handW: 11, elbowPole: [0.5, 1, 0.2] };
};
const crBottom = crPose(20);
const crTop = crPose(-40);

/* ═════════ Chunk 3 (before stage 7.5): machines, cables, bodyweight and single-leg moves ═════════ */

/** The hip for a shoulder position and torso lean (the inverse of `sh`). */
function hipUnder(s: V, torso: number): V {
  return [s[0] - Math.sin(torso * RAD) * TORSO, s[1] + Math.cos(torso * RAD) * TORSO];
}
/** Radius of the ab wheel, matching WHEEL_R in the rig. */
const WHEEL = 4.5;

/* Seated leg curl: legs out straight on the pad, thigh pad on top, heels pulled down and back under the seat. */
const slcHip: V = [48, 64];
const SLC_T = -8;
const slcKnee = off(slcHip, 23, 1);
const slcBase = { hip: slcHip, torso: SLC_T, kneeAt: slcKnee, footW: 5, hand: off(slcHip, 6, 5), elbowPole: [0.5, 0.2, -1] as V3 };
const slcStart: Pose = { ...slcBase, foot: off(slcKnee, 22, 1), toe: 80 };
const slcEnd: Pose = { ...slcBase, foot: off(slcKnee, -6, 21), toe: -10 };
const slcScene: Scenery[] = [
  { kind: 'bench', a: [34, 67], b: [slcKnee[0] - 2, 67] },
  { kind: 'line', a: behind(slcHip, SLC_T, 5), b: behind(sh(slcHip, SLC_T), SLC_T, 5) },
  // The thigh pad, pressing down just above the knees.
  { kind: 'line', a: off(slcKnee, -11, -7), b: off(slcKnee, -1, -7) },
];

/* Seated calf raise: pad on the lower thighs, balls of the feet on a block; the heels drop and rise, lifting the knees. */
const SCR_BALL: V = [74, 86];
const scrAnkle = (toe: number): V => [SCR_BALL[0] - Math.cos(toe * RAD) * 7, SCR_BALL[1] + Math.sin(toe * RAD) * 7];
const scrcHip: V = [44, 62.5];
const scrcPose = (toe: number): Pose => ({ hip: scrcHip, torso: 4, foot: scrAnkle(toe), footW: 6, toe, hand: [64, 58], handW: 9, elbowPole: [0.3, 1, 0] });
const scrcBottom = scrcPose(22);
const scrcTop = scrcPose(-35);

/* Back extension (45° bench): hips on the pad, heels hooked; hinge down until the chest points at the floor, then back to a straight line. */
const BE_T = 45;
const beHip: V = [56, 52];
/** Down the legs, from the hip toward the feet. */
const beLeg: V = [-Math.sin(BE_T * RAD), Math.cos(BE_T * RAD)];
/** Perpendicular to the legs, on their front (floor) side. */
const beFront: V = [Math.cos(BE_T * RAD), Math.sin(BE_T * RAD)];
const beFoot = off(beHip, beLeg[0] * 44.5, beLeg[1] * 44.5);
const beArms = (torso: number) => ({ hand: onTorso(beHip, torso, -4, 5), handW: 2, elbowPole: pressElbows(torso, 0.3, -1, 0.6) });
const beBase = { hip: beHip, foot: beFoot, footW: 5, toe: -45 };
const beTop: Pose = { ...beBase, torso: BE_T, neck: -10, ...beArms(BE_T) };
const beBottom: Pose = { ...beBase, torso: 125, neck: -5, ...beArms(125) };
const beAlong = (k: number, side: number): V => off(beHip, beLeg[0] * k + beFront[0] * side, beLeg[1] * k + beFront[1] * side);
const beScene: Scenery[] = [
  // Hip pad just under the front of the thighs, the foot plate under the heels, the frame between them.
  { kind: 'line', a: beAlong(3, 5), b: beAlong(14, 5) },
  { kind: 'line', a: beAlong(46.5, -5), b: beAlong(46.5, 6) },
  { kind: 'line', a: beAlong(9, 9), b: beAlong(46.5, 9) },
  { kind: 'line', a: beAlong(9, 9), b: [beAlong(9, 9)[0], 95] },
  { kind: 'line', a: beAlong(46.5, 9), b: [beAlong(46.5, 9)[0], 95] },
];

/* Overhead cable extension: facing away from the pulley in a split stance, elbows pinned up by the head; rope from behind the head to overhead. */
const oceHip: V = [56, 48];
const OCE_T = 22;
const oceElbow = onTorso(oceHip, OCE_T, 17, 4);
const oceBase = { hip: oceHip, torso: OCE_T, neck: -10, foot: [70, 92] as V, foot2: [42, 92] as V, toe2: -30, footW: 5, elbowAt: oceElbow, elbowW: 6, handW: 3 };
const oceStart: Pose = { ...oceBase, hand: onTorso(oceHip, OCE_T, 4, -9) };
const oceEnd: Pose = { ...oceBase, hand: onTorso(oceHip, OCE_T, 35, 6) };
const OCE_PULLEY: V = [8, 18];

/* Cable crunch: kneeling, rope held beside the head; the hips stay put over the knees and the trunk curls down. */
const ccKnee: V = [50, 92];
const ccHip: V = [49, 69.5];
const ccArms = (torso: number) => ({ hand: onTorso(ccHip, torso, 6, 5), handW: 4, elbowPole: pressElbows(torso, 0.3, -1, 0.5) });
const ccBase = { hip: ccHip, kneeAt: ccKnee, foot: [28, 91] as V, footW: 5, toe: -170 };
const ccStart: Pose = { ...ccBase, torso: 12, neck: 0, ...ccArms(12) };
const ccEnd: Pose = { ...ccBase, torso: 62, neck: 25, ...ccArms(62) };
const CC_PULLEY: V = [96, -14];

/* Hip abduction and adduction (front view): seated, knees pinned out in front; the thighs swing apart or together. */
const habHip: V = [56, 66];
const habKnee = off(habHip, 22, 1);
const habPose = (w: number): Pose => ({ hip: habHip, torso: -5, kneeAt: habKnee, foot: off(habKnee, 2, 22), footW: w, hand: off(habHip, 2, 4), handW: 13, elbowPole: [0.3, 0, -1] });
const habNarrow = habPose(6);
const habWide = habPose(17);

/* Rear delt fly (back view): seated facing the pad, arms out front at shoulder height, sweeping out and back in line with the body. */
const rpdHip: V = [56, 66];
const rpdSh = sh(rpdHip, 4);
const rpdBase = { hip: rpdHip, torso: 4, foot: [76, 92] as V, footW: 9 };
const rpdStart: Pose = { ...rpdBase, hand: off(rpdSh, 31, 3), handW: 5, elbowPole: [1, 0.4, 0] };
const rpdEnd: Pose = { ...rpdBase, hand: off(rpdSh, 2, 3), handW: SHOULDER + 31, elbowPole: [0, 0.4, -1] };

/* Machine row: seated, chest on the pad, handles pulled from arms straight out front to the lower ribs, toward you along a level arm. */
const mrHip: V = [46, 66];
const MR_T = 4;
const mrSh = sh(mrHip, MR_T);
const MR_Y = mrSh[1] + 9;
/** The handles' arm runs level from here, in front of the hands. */
const MR_PIVOT: V = [mrSh[0] + 46, MR_Y];
const mrBase = { hip: mrHip, torso: MR_T, foot: [70, 92] as V, footW: 8, handW: 9 };
const mrStart: Pose = { ...mrBase, hand: [mrSh[0] + 32, MR_Y], elbowPole: [0.3, 1, 0] };
const mrEnd: Pose = { ...mrBase, hand: [mrSh[0] + 5, MR_Y], elbowPole: [0.3, 0.3, -1] };
const mrPadTop = inFront(onTorso(mrHip, MR_T, -6, 0), MR_T, 5);
const mrPadLow = inFront(onTorso(mrHip, MR_T, -20, 0), MR_T, 5);
const mrScene: Scenery[] = [
  { kind: 'bench', a: [34, 69], b: [56, 69] },
  { kind: 'line', a: mrPadTop, b: mrPadLow },
  { kind: 'line', a: off(mrPadLow, 2, -3), b: [mrPadLow[0] + 14, mrPadLow[1] - 3] },
  { kind: 'dot', c: MR_PIVOT, r: 2.5 },
  { kind: 'line', a: off(MR_PIVOT, 4, -6), b: [MR_PIVOT[0] + 4, 95] },
];

/* Dips: straight arms on parallel bars, knees bent and shins crossed back; lean forward a little and lower until the shoulders pass the elbows. */
const DIP_HAND: V = [60, 50];
const DIP_W = 12;
const dipTopSh: V = [59, 16];
const dipBotSh: V = [56, 35];
const dipTop: Pose = { hip: hipUnder(dipTopSh, 8), torso: 8, foot: off(hipUnder(dipTopSh, 8), -17, 21), footW: 3, hand: DIP_HAND, handW: DIP_W, elbowPole: [0.2, 0, -1] };
const dipBot: Pose = { hip: hipUnder(dipBotSh, 24), torso: 24, neck: 5, foot: off(hipUnder(dipBotSh, 24), -17, 21), footW: 3, hand: DIP_HAND, handW: DIP_W, elbowPole: [0.2, 0, -1] };

/* Bench dip: hands on the bench edge behind, hips just off it, knees bent; lower the hips until the elbows reach about 90°. */
const BD_HAND: V = [42, 70];
const BD_T = -6;
const bdBase = { torso: BD_T, foot: [80, 92] as V, footW: 6, hand: BD_HAND, handW: 9, elbowPole: [0.1, 0, -1] as V3 };
const bdTop: Pose = { ...bdBase, hip: hipUnder([45, 36], BD_T) };
const bdBottom: Pose = { ...bdBase, hip: hipUnder([47, 52], BD_T) };

/* Arnold press: seated, dumbbells start in front of the shoulders with the elbows forward, then sweep out to the sides and press overhead. */
const apStart: Pose = { ...sdpBase, hand: off(sdpSh, 6, -3), handW: 6, elbowPole: [0.2, 1, 1] };
const apEnd: Pose = { ...sdpEnd };

/* Dumbbell overhead extension: one dumbbell in both hands, elbows pinned up by the head; from behind the head, press it up overhead. */
const DOE_T = 6;
const doeHip: V = [57, 47.6];
const doeSh = sh(doeHip, DOE_T);
const doeElbow = off(doeSh, 6, -16.5);
const doeBase = { hip: doeHip, torso: DOE_T, foot: ANKLE, footW: 5.5, elbowAt: doeElbow, elbowW: 6, handW: 1 };
const doeTop: Pose = { ...doeBase, hand: off(doeElbow, 2, -17) };
const doeBottom: Pose = { ...doeBase, hand: off(doeElbow, -12, 12) };

/* Hanging leg raise: from a dead hang, straight legs swing up past parallel as the pelvis curls; the body tips back a little. */
const hlrHang: Pose = { hip: [58, 54], torso: -3, foot: [57, 98], footW: 3, toe: -80, hand: [62, BAR_Y], handW: 12, elbowPole: [1, 0.7, -0.3] };
const hlrTop: Pose = { hip: [56, 50], torso: -12, foot: [99.8, 40], footW: 3, toe: 15, hand: [62, BAR_Y], handW: 12, elbowPole: [1, 0.7, -0.3] };

/* Ab wheel: kneeling, wheel under the shoulders; roll it out until the body is long and low, then pull back. */
const awKnee: V = [36, 92];
const AW_Y = 95 - WHEEL;
const awBase = { kneeAt: awKnee, foot: [14, 91] as V, footW: 5, toe: -170, handW: 5 };
const awStartHip: V = [40, 70];
const awEndHip: V = [54.8, 78.8];
const awStart: Pose = { ...awBase, hip: awStartHip, torso: 61, neck: -10, hand: [sh(awStartHip, 61)[0], AW_Y] };
const awEnd: Pose = { ...awBase, hip: awEndHip, torso: 80, neck: -15, hand: [sh(awEndHip, 80)[0] + 31, AW_Y] };

/* Single-leg press: one foot on the platform, the other resting on the floor. */
const slpFar = { foot2: [62, 92] as V, toe2: 0 };
const slpTop: Pose = { ...lpTop, ...slpFar };
const slpBottom: Pose = { ...lpBottom, ...slpFar };

/* Single-leg extension and curl: one leg works, the other stays where both start. */
const sleStart: Pose = { ...leStart, foot2: leStart.foot, toe2: 0 };
const sleEnd: Pose = { ...leEnd, foot2: leStart.foot, toe2: 0 };
const slcuStart: Pose = { ...llcStart, foot2: llcStart.foot, toe2: -100 };
const slcuEnd: Pose = { ...llcEnd, foot2: llcStart.foot, toe2: -100 };

/* Single-leg calf raise: ball of the near foot on a step, the far foot hooked behind the ankle, dumbbell in the near hand, far hand on a rail. */
const SLCR_RAIL: V = [84, 34];
const slcrPose = (toe: number): Pose => {
  const ankle = crAnkle(toe);
  const hip = off(ankle, -1.3, -44.4);
  return { hip, torso: 0, foot: ankle, foot2: off(ankle, -9, -9), footW: 3, toe, toe2: -30, hand: hang(hip, 0, 1.5), hand2: SLCR_RAIL, handW: 9 };
};
const slcrBottom = slcrPose(20);
const slcrTop = slcrPose(-40);

/* ═════════ Chunk 4: one-arm moves and core ═════════ */
// One-arm moves set `hand2` for the free hand; front and back views also set `handW2` and `oneHand`.

/* One-arm dumbbell row: far knee and far hand on a flat bench, near foot on the floor, near hand rows. */
const DBR_BENCH_Y = 75;
const dbrHip: V = [40, 49];
const DBR_T = 80;
const dbrSh = sh(dbrHip, DBR_T);
const dbrBase = { hip: dbrHip, torso: DBR_T, neck: -15, foot: [50, 92] as V, foot2: [16, DBR_BENCH_Y - 3] as V, toe2: -170, footW: 6, hand2: [80, DBR_BENCH_Y - 2] as V, handW: 9 };
const dbrStart: Pose = { ...dbrBase, hand: hang(dbrHip, DBR_T, -1) };
const dbrEnd: Pose = { ...dbrBase, hand: off(dbrSh, -10, 10) };

/* Single-arm seated cable row: the free hand rests on the far thigh. */
const SACR_THIGH: V = [52, 76];
const sacrStart: Pose = { ...scrStart, hand2: SACR_THIGH, handW: 6 };
const sacrEnd: Pose = { ...scrEnd, hand2: SACR_THIGH, handW: 6 };

/* Single-arm lat pulldown: one handle overhead, pulled down beside the shoulder; free hand on the thigh. */
const SAPD_THIGH: V = [60, 60];
const sapdBase = { hip: pdHip, foot: [72, 92] as V, footW: 6, hand2: SAPD_THIGH, handW2: 7 };
const sapdStart: Pose = { ...sapdBase, torso: -8, hand: [52, 2], handW: 10, elbowPole: [0.3, 1, -0.4] };
const sapdEnd: Pose = { ...sapdBase, torso: -12, hand: off(sh(pdHip, -12), 4, 8), handW: 13, elbowPole: [0.3, 1, -0.6] };

/* Single-arm pushdown: one handle; the free arm hangs at the side. */
const sapuFree = off(pushElbow, 1, 17);
const sapuBase = { ...pushBase, hand2: sapuFree, handW: 7, handW2: 7.5 };
const sapuStart: Pose = { ...sapuBase, hand: off(pushElbow, 16, -5) };
const sapuEnd: Pose = { ...sapuBase, hand: off(pushElbow, 4, 17) };

/* Single-arm cable curl: low pulley, one handle; the free arm hangs. */
const saccBase = { ...bcBase, hand2: off(curlElbow, 1.5, 17), handW2: 9 };
const saccStart: Pose = { ...saccBase, hand: off(curlElbow, 1.5, 17) };
const saccEnd: Pose = { ...saccBase, hand: off(curlElbow, 9, -14) };

/*
 * Concentration curl: seated, knees apart, leaning forward; the near elbow rests on the inside of
 * the near thigh just above the knee and the dumbbell hangs between the legs. Free hand on the far knee.
 */
const ccuHip: V = [46, 76];
const CCU_T = 35;
/** On the inside of the near thigh, about 85% of the way to the knee (rig knee: lateral 15.4, y 70.6, fwd 65.5). */
const ccuElbow: V = [62.6, 68.4];
const ccuBase = {
  hip: ccuHip,
  torso: CCU_T,
  neck: -10,
  foot: [70, 92] as V,
  footW: 13,
  kneePole: [0.5, 0, 1] as V3,
  elbowAt: ccuElbow,
  elbowW: 11.3,
  handW: 10,
  // Braced on the far thigh, forearm hanging: a pinned elbow draws the forearm at full length.
  hand2: off(ccuElbow, 2, 16.8),
  handW2: 12,
};
const ccuStart: Pose = { ...ccuBase, hand: off(ccuElbow, 1, 17) };
const ccuEnd: Pose = { ...ccuBase, hand: off(ccuElbow, 8, -14), handW: 9 };

/* Single-arm lateral raise: the near arm sweeps out to shoulder height; the free arm hangs. */
const salrBase = { ...latBase, hand2: latStart.hand, handW2: 10 };
const salrStart: Pose = { ...salrBase, hand: latStart.hand, handW: 10 };
const salrEnd: Pose = { ...salrBase, hand: latEnd.hand, handW: latEnd.handW };

/* Cable lateral raise: low pulley on the far side, the cable runs across the front of the body. */
const CLR_PULLEY: V = [CX - 26, 91];
const clrStart: Pose = { ...salrBase, hand: off(latSh, 6, 32), handW: 0 };
const clrEnd: Pose = { ...salrBase, hand: latEnd.hand, handW: latEnd.handW };

/* Forearm plank: a straight line from heels to head, elbows under the shoulders. Held still. */
const PL_ANKLE: V = [10, 89];
const PL_SH_Y = 74;
const plShX = PL_ANKLE[0] + Math.sqrt(74.6 ** 2 - (PL_ANKLE[1] - PL_SH_Y) ** 2);
const PL_T = Math.atan2(plShX - PL_ANKLE[0], PL_ANKLE[1] - PL_SH_Y) / RAD;
const plHip = hipUnder([plShX, PL_SH_Y], PL_T);
const plElbow: V = [plShX, 92];
const plank: Pose = { hip: plHip, torso: PL_T, neck: 10, foot: PL_ANKLE, footW: 4, toe: -60, elbowAt: plElbow, elbowW: 7, hand: [plShX + 17, 92], handW: 5 };

/* Dead bug: on the back, knees over the hips; the opposite arm and leg reach out and come back, then the other pair. */
const dbHip: V = [72, 89];
const dbSh = sh(dbHip, -90);
const DB_UP: V = [dbSh[0] + 1, dbSh[1] - 34];
const DB_OVER: V = [dbSh[0] - 33, dbSh[1] - 8];
const DB_TABLE: V = [dbHip[0] + 22, dbHip[1] - 23];
const DB_OUT: V = [dbHip[0] + 43.5, dbHip[1] - 8];
const dbBase = { hip: dbHip, torso: -90, neck: 0, footW: 5, handW: 8 };
const dbStart: Pose = { ...dbBase, hand: DB_OVER, hand2: DB_UP, foot: DB_TABLE, foot2: DB_OUT };
const dbEnd: Pose = { ...dbBase, hand: DB_UP, hand2: DB_OVER, foot: DB_OUT, foot2: DB_TABLE };

/* ═════════ Chunk 5: movement variants on the existing rig ═════════ */

/** Pivot on the perpendicular bisector of `a` and `b`, at `dist` along the unit normal (right-hand side of a→b when `dist > 0`). */
function leverPivot(a: V, b: V, dist: number): V {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [mx - (dy / len) * dist, my + (dx / len) * dist];
}

/** Seated lever pulldown helper (machine and plate-loaded variants). */
function leverPulldown(o: {
  startHand: V;
  endHand: V;
  startTorso: number;
  endTorso: number;
  handW: [number, number];
  elbows: V3;
  grip?: 'neutral';
  oneHand?: boolean;
  freeHand?: V;
  freeHandW?: number;
  pivotDist?: number;
}): Figure {
  const base = {
    hip: pdHip,
    foot: [72, 92] as V,
    footW: 6,
    ...(o.freeHand ? { hand2: o.freeHand, handW2: o.freeHandW } : {}),
  };
  const start: Pose = { ...base, torso: o.startTorso, hand: o.startHand, handW: o.handW[0], elbowPole: o.elbows };
  const end: Pose = { ...base, torso: o.endTorso, hand: o.endHand, handW: o.handW[1], elbowPole: o.elbows };
  // Pivot far enough behind the seat that the straight lever barely changes length over the stroke.
  const pivot = leverPivot(o.startHand, o.endHand, o.pivotDist ?? 56);
  return {
    start,
    end,
    prop: 'handle',
    grip: o.grip,
    oneHand: o.oneHand,
    views: [
      {
        view: 'side',
        lever: pivot,
        scenery: [
          { kind: 'box', x: 32, y: 66, w: 24, h: 29 },
          { kind: 'dot', c: [66, 57], r: 3 },
          { kind: 'dot', c: pivot, r: 2.5 },
          { kind: 'line', a: pivot, b: [pivot[0], 95] },
        ],
      },
      {
        view: 'back',
        scenery: [{ kind: 'box', x: CX - 12, y: 66, w: 24, h: 29 }],
      },
    ],
  };
}

/* Close-grip lat pulldown: narrow grip, elbows pulled down in front of the ribs. */
const CG_PD_GRIP = 6;
const CG_PD_ELBOWS: V3 = [0.3, 0.9, 0.5];
const cgPdStart: Pose = { hip: pdHip, torso: -8, foot: [72, 92], footW: 6, hand: [52, 2], handW: CG_PD_GRIP, elbowPole: CG_PD_ELBOWS };
const cgPdEnd: Pose = { hip: pdHip, torso: -14, foot: [72, 92], footW: 6, hand: off(sh(pdHip, -14), 10, 6), handW: CG_PD_GRIP, elbowPole: CG_PD_ELBOWS };

/* Pendlay row: torso flat, plate starts on the floor, explosive pull to the lower chest. */
const prHip: V = [44, 52.5];
const PR_T = 88;
const prStart: Pose = { hip: prHip, torso: PR_T, neck: -20, foot: ANKLE, footW: 5.5, kneePole: [0.2, 0, 1], hand: [74, 86], handW: 10.5 };
const prEnd: Pose = { hip: prHip, torso: PR_T, neck: -20, foot: ANKLE, footW: 5.5, kneePole: [0.2, 0, 1], hand: onTorso(prHip, PR_T, -12, 8), handW: 10.5, elbowPole: [0.7, -0.6, -0.4] };

/* Seal row: lying face down on a high flat bench so hanging arms and plates clear the floor. */
const srHip: V = [44, 48];
const SR_T = 90;
const srSh = sh(srHip, SR_T);
// Keep the legs nearly straight (44.5 of 45 reach) so the knees stay clear above the bench pad.
const srStart: Pose = { hip: srHip, torso: SR_T, neck: -10, foot: [-0.5, 49], footW: 5.5, toe: -90, hand: [srSh[0], 82], handW: 10.5 };
const srEnd: Pose = { hip: srHip, torso: SR_T, neck: -10, foot: [-0.5, 49], footW: 5.5, toe: -90, hand: [srSh[0] - 8, 57], handW: 10.5, elbowPole: [0.8, -0.5, -0.3] };
const srScene: Scenery[] = [
  { kind: 'bench', a: [2, 53], b: [78, 53], legs: false },
  { kind: 'line', a: [10, 55], b: [10, 95] },
  { kind: 'line', a: [58, 55], b: [58, 95] },
];

/* Inverted row: heels planted, body held straight on an arc about the ankles toward a fixed bar. */
const IR_ANKLE: V = [95, 92];
const IR_LEN = 73;
const IR_BAR: V = [38, 43];
const irPose = (torso: number): Pose => {
  const s: V = [IR_ANKLE[0] + Math.sin(torso * RAD) * IR_LEN, IR_ANKLE[1] - Math.cos(torso * RAD) * IR_LEN];
  return {
    hip: hipUnder(s, torso),
    torso,
    neck: 5,
    foot: IR_ANKLE,
    footW: 5,
    toe: 45,
    hand: IR_BAR,
    handW: 12,
    elbowPole: pressElbows(torso, 0.5, 1, 0.4),
  };
};
const irStart = irPose(-76.5);
const irEnd = irPose(-50);

/* Plate-loaded chest-supported row: chest on an angled pad, overhead lever arms pull toward the ribs. */
const plCsStart: Pose = { ...csStart, hand: off(csSh, 18, 26), handW: 10 };
const plCsEnd: Pose = { ...csEnd, hand: off(csSh, -6, 15), handW: 11, elbowPole: [0.3, -0.5, -1] };
const PL_CS_PIVOT = leverPivot(plCsStart.hand, plCsEnd.hand, 56);

/* Smith incline press: vertical bar path at the bottom hand's x. */
const smithIncBotHand = incBar.bottom.hand;
const smithIncTop: Pose = { ...incBar.top, hand: [smithIncBotHand[0], incBar.top.hand[1]] };
const smithIncBottom: Pose = incBar.bottom;
const SMITH_INC_X = smithIncBotHand[0];

/* Machine incline press: seated reclined, handles press upward and forward on an overhead lever. */
const mipHip: V = [52, 66];
const MIP_T = -30;
const mipSh = sh(mipHip, MIP_T);
const mipBase = { hip: mipHip, torso: MIP_T, foot: [78, 92] as V, footW: 9, elbowPole: pressElbows(MIP_T, 0.7, 0.5, 0.5) };
const mipStart: Pose = { ...mipBase, hand: off(mipSh, 7, -1), handW: 15 };
const mipEnd: Pose = { ...mipBase, hand: off(mipSh, 22, -25), handW: 10 };
const MIP_PIVOT = leverPivot(mipStart.hand, mipEnd.hand, -56);

/* Incline push-up: hands on a raised box, body kept straight from heels to shoulders. */
const IPU_ANKLE: V = [14, 89];
const IPU_LEN = 73;
const IPU_BOX = { x: 72, y: 69, w: 18, h: 26 };
const IPU_HAND: V = [78, 67];
const ipuPose = (torso: number): Pose => {
  const s: V = [IPU_ANKLE[0] + Math.sin(torso * RAD) * IPU_LEN, IPU_ANKLE[1] - Math.cos(torso * RAD) * IPU_LEN];
  return {
    hip: hipUnder(s, torso),
    torso,
    neck: 10,
    foot: IPU_ANKLE,
    toe: -60,
    hand: IPU_HAND,
    elbow: 1,
  };
};
const ipuTop = ipuPose(44);
const ipuBottom = ipuPose(62);

/* High-to-low cable fly: pulleys above the shoulders, stronger forward lean, hands meet low at the hips. */
const htlHip: V = [56, 47.5];
const HTL_T = 20;
const htlSh = sh(htlHip, HTL_T);
const htlBase = { hip: htlHip, torso: HTL_T, foot: [68, 92] as V, foot2: [44, 92] as V, toe2: -30, footW: 6 };
const htlStart: Pose = { ...htlBase, hand: off(htlSh, -2, -10), handW: SHOULDER + 31, elbowPole: [0, 0.5, -1] };
const htlEnd: Pose = { ...htlBase, hand: off(htlSh, 18, 25), handW: 3, elbowPole: [1, 0.4, 0.2] };
const HTL_PULLEY_Y = cfSh[1] - 20;

/* Low-to-high cable fly: low pulleys, slight lean, hands sweep up to meet above shoulder height. */
const lthHip: V = [56, 47.5];
const LTH_T = 5;
const lthSh = sh(lthHip, LTH_T);
const lthBase = { hip: lthHip, torso: LTH_T, foot: [68, 92] as V, foot2: [44, 92] as V, toe2: -30, footW: 6 };
const lthStart: Pose = { ...lthBase, hand: off(lthSh, 0, 20), handW: SHOULDER + 28, elbowPole: [0, 0.5, -1] };
const lthEnd: Pose = { ...lthBase, hand: off(lthSh, 26, -2), handW: 8, elbowPole: [1, 0.5, 0.2] };
const LTH_PULLEY_Y = 85;

/* Incline dumbbell fly: 30° bench, soft elbows sweeping out wide from above the upper chest. */
const incSh = sh(incHip, INC);
const incFlyTop: Pose = { ...incBar.top, hand: [incSh[0] + 4, incSh[1] - 31], handW: 5, elbowPole: pressElbows(INC, 1, 0, 0.3) };
const incFlyBottom: Pose = { ...incBar.top, hand: off(incSh, 4, 2), handW: SHOULDER + 30, elbowPole: pressElbows(INC, 0, 1, 0.3) };

/* Standing dumbbell press: upright standing base, dumbbells press from ear height straight overhead. */
const stdpBase = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, elbowPole: [1, 0.6, 0] as V3 };
const stdpStart: Pose = { ...stdpBase, hand: off(ohpSh, 2, -5), handW: 17 };
const stdpEnd: Pose = { ...stdpBase, hand: off(ohpSh, 2, -33), handW: 9 };

/* Smith overhead press: bar moves on a vertical rail at x = ohpSh[0] + 3.5. */
const SMITH_OHP_X = ohpSh[0] + 3.5;
const smithOhpStart: Pose = { ...ohpStart, hand: [SMITH_OHP_X, ohpStart.hand[1]] };
const smithOhpEnd: Pose = { ...ohpEnd, hand: [SMITH_OHP_X, ohpEnd.hand[1]] };

/* Seated lateral raise: upright on a bench, arms swing out straight to shoulder height. */
const slrSeatHip: V = [56, 66];
const slrSeatSh = sh(slrSeatHip, 0);
const slrSeatBase = { hip: slrSeatHip, torso: 0, foot: [76, 92] as V, footW: 9, elbowPole: [0, -0.3, -1] as V3 };
const slrSeatStart: Pose = { ...slrSeatBase, hand: off(slrSeatSh, 4, 33), handW: 10 };
const slrSeatEnd: Pose = { ...slrSeatBase, hand: off(slrSeatSh, 5, 1), handW: SHOULDER + 33 };

/* Barbell shrug: same straight vertical trap shrug with barbell hand width. */
const bshBase = { hip: STAND_HIP, torso: 0, foot: ANKLE, footW: 5.5, handW: 10.5 };
const bshStart: Pose = { ...bshBase, hand: hang(STAND_HIP, 0, 2) };
const bshEnd: Pose = { ...bshBase, shrug: SHRUG, hand: off(hang(STAND_HIP, 0, 2), 0, -SHRUG) };

/* Rope hammer curl: low pulley rope, neutral grip hands close at bottom and slightly wider at top. */
const rhcStart: Pose = { ...curlBase, hand: off(curlElbow, 1.5, 17), handW: 4 };
const rhcEnd: Pose = { ...curlBase, hand: off(curlElbow, 9, -14), handW: 7 };

/* Spider curl: chest flat against an angled pad, upper arms hang straight down vertically. */
const spHip: V = [46, 56];
const SP_T = 50;
const spSh = sh(spHip, SP_T);
const spElbow = off(spSh, 0, 18);
const spBase = { hip: spHip, torso: SP_T, neck: -15, foot: [34, 92] as V, footW: 6, elbowAt: spElbow, elbowW: 9.5, handW: 9.5 };
const spStart: Pose = { ...spBase, hand: off(spElbow, 0.5, 17) };
const spEnd: Pose = { ...spBase, hand: off(spElbow, 15, -8) };
const spPadLow = inFront(onTorso(spHip, SP_T, -26, 0), SP_T, 5);
const spScene: Scenery[] = [
  { kind: 'line', a: spPadLow, b: inFront(onTorso(spHip, SP_T, 2, 0), SP_T, 5) },
  { kind: 'line', a: off(spPadLow, 4, 3), b: [spPadLow[0] + 4, 95] },
];

/* Rope pushdown: elbows pinned, hands start close on the rope and split apart at the bottom. */
const rpStart: Pose = { ...pushBase, hand: off(pushElbow, 16, -5), handW: 4 };
const rpEnd: Pose = { ...pushBase, hand: off(pushElbow, 4, 17), handW: 12 };

/* Glute bridge: upper back and head stay on the floor; hips drive up with barbell across the crease. */
const gbStart: Pose = {
  hip: [60, 89],
  torso: -90,
  neck: 0,
  foot: [80, 92],
  hand: [63, 83],
  elbow: -1,
};
const GB_TOP_T = -125;
const gbTopHip = hipUnder([30, 89], GB_TOP_T);
const gbEnd: Pose = {
  hip: gbTopHip,
  torso: GB_TOP_T,
  neck: 35,
  foot: [80, 92],
  hand: [gbTopHip[0], gbTopHip[1] - 4],
  elbow: -1,
};

/* Smith hip thrust: vertical bar path at x = 64 while upper back pivots on the bench. */
const SMITH_HT_X = 64;
const HIP_LOAD_OFFSET = 4;
/** Hip point whose `loadAt: 'hip'` point (4 units in front of the torso) sits at `loadX`. */
const hipForLoadX = (loadX: number, hipY: number, torso: number): V => [
  loadX - Math.sin((torso + 90) * RAD) * HIP_LOAD_OFFSET,
  hipY,
];
const SHT_BOT_T = -42;
const SHT_TOP_T = -93;
const shtFoot: V = [84, 92];
const shtStart: Pose = { hip: hipForLoadX(SMITH_HT_X, 82, SHT_BOT_T), torso: SHT_BOT_T, neck: 25, foot: shtFoot, hand: [SMITH_HT_X, 76], elbow: -1 };
const shtEnd: Pose = { hip: hipForLoadX(SMITH_HT_X, 61, SHT_TOP_T), torso: SHT_TOP_T, neck: 45, foot: shtFoot, hand: [SMITH_HT_X, 55], elbow: -1 };

const MCP_PIVOT: V = [mcpSh[0] + 19, 92];
const machineChestPressFigure: Figure = {
  start: mcpStart,
  end: mcpEnd,
  prop: 'handle',
  views: [
    {
      view: 'side',
      lever: MCP_PIVOT,
      scenery: [
        { kind: 'bench', a: [38, 69], b: [60, 69] },
        { kind: 'line', a: behind(mcpHip, MCP_T, 5), b: behind(off(mcpSh, -1.7, -8), MCP_T, 5) },
        { kind: 'dot', c: MCP_PIVOT, r: 2.5 },
      ],
    },
  ],
};

/* Hanging knee raise: bent knees tuck up toward the chest as the pelvis rolls back (no legArc). */
const hkrHang: Pose = { hip: [58, 54], torso: -3, foot: [54, 96], footW: 3, toe: -75, hand: [62, BAR_Y], handW: 12, elbowPole: [1, 0.7, -0.3] };
const hkrTop: Pose = { hip: [56, 51], torso: -14, foot: [74, 65], footW: 3, toe: -55, kneePole: [0, -1, 1], hand: [62, BAR_Y], handW: 12, elbowPole: [1, 0.7, -0.3] };

/* Pendulum squat pivot: placed behind the back pad on the bisector of the shoulder-pad travel. */
const psPivot = leverPivot(onTorso(hsTopHip, HS_T, 0, -2.5), onTorso(hsBotHip, HS_T, 0, -2.5), 56);

/* Lying leg raise: head and shoulders flat on floor; straight legs swing up to vertical (legArc). */
const llrHip: V = [56, 89];
const llrBase = { hip: llrHip, torso: -90, neck: 0, footW: 4, hand: [54, 92] as V, handW: 9, elbow: 1 };
const llrStart: Pose = { ...llrBase, foot: [100, 88], toe: 80 };
const llrEnd: Pose = { ...llrBase, foot: [56, 45], toe: 0 };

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
  // ───── Chunk 2 ─────
  'assisted-pull-up': {
    start: apuHang,
    end: apuTop,
    prop: 'kneePad',
    loadAt: 'knee',
    views: [
      { view: 'side', scenery: [{ kind: 'dot', c: [62, BAR_Y], r: 2.2 }, { kind: 'line', a: [70, BAR_Y], b: [70, 95] }] },
      { view: 'back', scenery: [{ kind: 'line', a: [CX - 28, BAR_Y], b: [CX + 28, BAR_Y] }] },
    ],
  },
  'hack-squat': { start: hsTop, end: hsBottom, prop: 'none', tempo: 1.4, views: [{ view: 'side', scenery: hsScene }] },
  'step-up': { start: stepStart, end: stepEnd, prop: 'dumbbell', tempo: 1.4, views: [{ view: 'side', scenery: [{ kind: 'box', ...STEP_BOX }] }] },
  'incline-dumbbell-curl': { start: idcStart, end: idcEnd, prop: 'dumbbell', tempo: 1.1, views: [{ view: 'side', scenery: idcScene }] },
  'preacher-curl': { start: pcStart, end: pcEnd, prop: 'barbell', tempo: 1.1, views: [{ view: 'side', scenery: pcScene }] },
  't-bar-row': { start: tbStart, end: tbEnd, prop: 'barbell', tempo: 1.1, views: [{ view: 'side', lever: [4, 93] }] },
  'dumbbell-shrug': { start: shrugStart, end: shrugEnd, prop: 'dumbbell', tempo: 0.9, views: [FRONT, SIDE] },
  'chest-supported-row': { start: csStart, end: csEnd, prop: 'dumbbell', grip: 'neutral', tempo: 1.1, views: [{ view: 'side', scenery: csScene }] },
  'machine-shoulder-press': {
    start: mspStart,
    end: mspEnd,
    prop: 'handle',
    views: [
      { view: 'front', scenery: [{ kind: 'box', x: CX - 10, y: 71, w: 20, h: 24 }] },
      {
        view: 'side',
        scenery: [
          { kind: 'bench', a: [44, 71], b: [64, 71] },
          { kind: 'line', a: behind(mspHip, MSP_T, 5), b: behind(off(mspSh, -0.8, -8), MSP_T, 5) },
        ],
      },
    ],
  },
  'machine-chest-press': machineChestPressFigure,
  'leg-extension': {
    start: leStart,
    end: leEnd,
    prop: 'pad',
    loadAt: 'foot',
    tempo: 1.2,
    views: [
      {
        view: 'side',
        scenery: [
          { kind: 'bench', a: [36, 67], b: [leKnee[0] - 2, 67] },
          { kind: 'line', a: behind(leHip, LE_T, 5), b: behind(sh(leHip, LE_T), LE_T, 5) },
        ],
      },
    ],
  },
  'lying-leg-curl': {
    start: llcStart,
    end: llcEnd,
    prop: 'pad',
    loadAt: 'foot',
    tempo: 1.2,
    views: [{ view: 'side', scenery: [{ kind: 'bench', a: [llcKnee[0] + 4, 71], b: [94, 71] }, { kind: 'dot', c: [86, 78], r: 1.8 }] }],
  },
  'seated-cable-row': {
    start: scrStart,
    end: scrEnd,
    prop: 'handle',
    tempo: 1.2,
    views: [
      {
        view: 'side',
        cable: [86, 62],
        scenery: [
          { kind: 'bench', a: [20, 82], b: [56, 82] },
          { kind: 'line', a: [80, 70], b: [80, 90] },
          { kind: 'line', a: [86, 58], b: [86, 95] },
          { kind: 'dot', c: [86, 62], r: 2.5 },
        ],
      },
    ],
  },
  // Side-on, the arms swing toward the camera, so it's front only.
  'pec-deck': { start: pdkStart, end: pdkEnd, prop: 'handle', arc: true, tempo: 1.3, views: [{ view: 'front', scenery: [{ kind: 'box', x: CX - 10, y: 69, w: 20, h: 26 }] }] },
  'dumbbell-fly': {
    start: flyTop,
    end: flyBottom,
    prop: 'dumbbell',
    arc: true,
    tempo: 1.4,
    views: [
      { view: 'front', scenery: [{ kind: 'box', x: CX - 7, y: 67, w: 14, h: 28 }] },
      { view: 'side', scenery: [{ kind: 'bench', a: [30, 67], b: [84, 67] }] },
    ],
  },
  'cable-fly': {
    start: cfStart,
    end: cfEnd,
    prop: 'handle',
    arc: true,
    tempo: 1.3,
    views: [
      {
        view: 'front',
        cable: [CX + 48, CF_PULLEY_Y],
        cable2: [CX - 48, CF_PULLEY_Y],
        scenery: [
          { kind: 'line', a: [CX + 52, -12], b: [CX + 52, 95] },
          { kind: 'line', a: [CX - 52, -12], b: [CX - 52, 95] },
          { kind: 'dot', c: [CX + 48, CF_PULLEY_Y], r: 2.2 },
          { kind: 'dot', c: [CX - 48, CF_PULLEY_Y], r: 2.2 },
        ],
      },
    ],
  },
  'skull-crusher': { start: scTop, end: scBottom, prop: 'barbell', tempo: 1.2, views: flatScene() },
  'face-pull': {
    start: fpStart,
    end: fpEnd,
    prop: 'handle',
    tempo: 1.2,
    views: [
      { view: 'side', cable: FP_PULLEY, scenery: [{ kind: 'dot', c: FP_PULLEY, r: 2.5 }, { kind: 'line', a: [FP_PULLEY[0] + 5, -14], b: [FP_PULLEY[0] + 5, 95] }] },
      // Front-on: the elbows flare high and the hands split beside the ears.
      FRONT,
    ],
  },
  'straight-arm-pulldown': {
    start: sapStart,
    end: sapEnd,
    prop: 'bar',
    arc: true,
    tempo: 1.3,
    views: [{ view: 'side', cable: SAP_PULLEY, scenery: [{ kind: 'dot', c: SAP_PULLEY, r: 2.5 }, { kind: 'line', a: [SAP_PULLEY[0] + 5, -20], b: [SAP_PULLEY[0] + 5, 95] }] }],
  },
  'standing-calf-raise': {
    start: crBottom,
    end: crTop,
    prop: 'pad',
    loadAt: 'shoulder',
    tempo: 1.1,
    views: [
      {
        view: 'side',
        lever: [24, 6],
        scenery: [
          { kind: 'box', x: CR_BALL[0] - 4, y: CR_BALL[1] + 3, w: 20, h: 95 - CR_BALL[1] - 3 },
          { kind: 'line', a: [24, 6], b: [24, 95] },
        ],
      },
    ],
  },
  // ───── Chunk 3 ─────
  'leg-curl': { start: slcStart, end: slcEnd, prop: 'pad', loadAt: 'foot', tempo: 1.2, views: [{ view: 'side', scenery: slcScene }] },
  'seated-calf-raise': {
    start: scrcBottom,
    end: scrcTop,
    prop: 'pad',
    loadAt: 'knee',
    tempo: 1.1,
    views: [
      {
        view: 'side',
        scenery: [
          { kind: 'bench', a: [30, 65.5], b: [54, 65.5] },
          { kind: 'box', x: SCR_BALL[0] - 4, y: SCR_BALL[1] + 3, w: 16, h: 95 - SCR_BALL[1] - 3 },
        ],
      },
    ],
  },
  'back-extension': { start: beTop, end: beBottom, prop: 'none', tempo: 1.4, views: [{ view: 'side', scenery: beScene }] },
  'overhead-cable-extension': {
    start: oceStart,
    end: oceEnd,
    prop: 'handle',
    tempo: 1.2,
    views: [{ view: 'side', cable: OCE_PULLEY, scenery: [{ kind: 'dot', c: OCE_PULLEY, r: 2.5 }, { kind: 'line', a: [OCE_PULLEY[0] - 5, -14], b: [OCE_PULLEY[0] - 5, 95] }] }],
  },
  'cable-crunch': {
    start: ccStart,
    end: ccEnd,
    prop: 'handle',
    tempo: 1.2,
    views: [{ view: 'side', cable: CC_PULLEY, scenery: [{ kind: 'dot', c: CC_PULLEY, r: 2.5 }, { kind: 'line', a: [CC_PULLEY[0] + 5, -20], b: [CC_PULLEY[0] + 5, 95] }] }],
  },
  // Front-on, so the knees can be seen moving apart (pads on the outside) or together (pads on the inside).
  'hip-abduction': { start: habNarrow, end: habWide, prop: 'pad', loadAt: 'knee', tempo: 1.2, views: [{ view: 'front', scenery: [{ kind: 'box', x: CX - 12, y: 69, w: 24, h: 26 }] }] },
  'hip-adduction': { start: habWide, end: habNarrow, prop: 'pad', loadAt: 'knee', tempo: 1.2, views: [{ view: 'front', scenery: [{ kind: 'box', x: CX - 12, y: 69, w: 24, h: 26 }] }] },
  // From behind, the arms sweep out toward the camera's sides; side-on they would only get shorter.
  'reverse-pec-deck': { start: rpdStart, end: rpdEnd, prop: 'handle', arc: true, tempo: 1.3, views: [{ view: 'back', scenery: [{ kind: 'box', x: CX - 10, y: 69, w: 20, h: 26 }] }] },
  'cable-curl': {
    start: bcStart,
    end: bcEnd,
    prop: 'bar',
    tempo: 1.1,
    views: [
      { view: 'side', cable: [90, 91], scenery: [{ kind: 'dot', c: [90, 91], r: 2.5 }, { kind: 'line', a: [95, 40], b: [95, 95] }] },
      { view: 'front', cable: [CX, 91], scenery: [{ kind: 'dot', c: [CX, 91], r: 2.5 }] },
    ],
  },
  'machine-row': { start: mrStart, end: mrEnd, prop: 'handle', tempo: 1.2, views: [{ view: 'side', lever: MR_PIVOT, scenery: mrScene }] },
  dips: {
    start: dipTop,
    end: dipBot,
    prop: 'none',
    ground: false,
    tempo: 1.2,
    views: [
      {
        view: 'side',
        scenery: [
          { kind: 'line', a: [42, DIP_HAND[1] + 1.5], b: [80, DIP_HAND[1] + 1.5] },
          { kind: 'line', a: [76, DIP_HAND[1] + 1.5], b: [76, 95] },
        ],
      },
      {
        view: 'front',
        scenery: [
          { kind: 'dot', c: [CX - DIP_W, DIP_HAND[1] + 1.5], r: 2.2 },
          { kind: 'dot', c: [CX + DIP_W, DIP_HAND[1] + 1.5], r: 2.2 },
          { kind: 'line', a: [CX - DIP_W - 1, DIP_HAND[1] + 3], b: [CX - DIP_W - 1, 95] },
          { kind: 'line', a: [CX + DIP_W + 1, DIP_HAND[1] + 3], b: [CX + DIP_W + 1, 95] },
        ],
      },
    ],
  },
  'bench-dip': { start: bdTop, end: bdBottom, prop: 'none', tempo: 1.2, views: [{ view: 'side', scenery: [{ kind: 'bench', a: [16, BD_HAND[1] + 2], b: [44, BD_HAND[1] + 2] }] }] },
  'arnold-press': {
    start: apStart,
    end: apEnd,
    prop: 'dumbbell',
    tempo: 1.4,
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
  'dumbbell-overhead-extension': { start: doeBottom, end: doeTop, prop: 'dumbbell', grip: 'neutral', tempo: 1.2, views: [SIDE, FRONT] },
  'hanging-leg-raise': {
    start: hlrHang,
    end: hlrTop,
    prop: 'none',
    ground: false,
    legArc: true,
    tempo: 1.4,
    views: [{ view: 'side', scenery: [{ kind: 'dot', c: [62, BAR_Y], r: 2.2 }] }],
  },
  'ab-wheel': { start: awStart, end: awEnd, prop: 'wheel', tempo: 1.6, views: [SIDE] },
  'single-leg-press': {
    start: slpTop,
    end: slpBottom,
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
  'single-leg-extension': {
    start: sleStart,
    end: sleEnd,
    prop: 'pad',
    loadAt: 'foot',
    tempo: 1.2,
    views: [
      {
        view: 'side',
        scenery: [
          { kind: 'bench', a: [36, 67], b: [leKnee[0] - 2, 67] },
          { kind: 'line', a: behind(leHip, LE_T, 5), b: behind(sh(leHip, LE_T), LE_T, 5) },
        ],
      },
    ],
  },
  'single-leg-curl': {
    start: slcuStart,
    end: slcuEnd,
    prop: 'pad',
    loadAt: 'foot',
    tempo: 1.2,
    views: [{ view: 'side', scenery: [{ kind: 'bench', a: [llcKnee[0] + 4, 71], b: [94, 71] }, { kind: 'dot', c: [86, 78], r: 1.8 }] }],
  },
  'single-leg-calf-raise': {
    start: slcrBottom,
    end: slcrTop,
    prop: 'dumbbell',
    tempo: 1.1,
    views: [
      {
        view: 'side',
        scenery: [
          { kind: 'box', x: CR_BALL[0] - 4, y: CR_BALL[1] + 3, w: 20, h: 95 - CR_BALL[1] - 3 },
          { kind: 'line', a: [SLCR_RAIL[0] + 2, SLCR_RAIL[1] - 4], b: [SLCR_RAIL[0] + 2, 95] },
        ],
      },
    ],
  },
  // ───── Chunk 4 ─────
  'dumbbell-row': {
    start: dbrStart,
    end: dbrEnd,
    prop: 'dumbbell',
    tempo: 1.1,
    views: [{ view: 'side', scenery: [{ kind: 'bench', a: [8, DBR_BENCH_Y], b: [90, DBR_BENCH_Y] }] }],
  },
  'single-arm-cable-row': {
    start: sacrStart,
    end: sacrEnd,
    prop: 'handle',
    tempo: 1.2,
    views: [
      {
        view: 'side',
        cable: [86, 62],
        scenery: [
          { kind: 'bench', a: [20, 82], b: [56, 82] },
          { kind: 'line', a: [80, 70], b: [80, 90] },
          { kind: 'line', a: [86, 58], b: [86, 95] },
          { kind: 'dot', c: [86, 62], r: 2.5 },
        ],
      },
    ],
  },
  'single-arm-lat-pulldown': {
    start: sapdStart,
    end: sapdEnd,
    prop: 'handle',
    oneHand: true,
    // The hand swings out and down, so the elbow drops to the side instead of flaring level.
    arc: true,
    views: [
      {
        view: 'side',
        cable: [52, -18],
        scenery: [
          { kind: 'box', x: 32, y: 66, w: 24, h: 29 },
          { kind: 'dot', c: [52, -18], r: 2.5 },
          { kind: 'dot', c: [66, 57], r: 3 },
        ],
      },
      {
        view: 'back',
        cable: [CX - 9, -18],
        scenery: [
          { kind: 'box', x: CX - 12, y: 66, w: 24, h: 29 },
          { kind: 'dot', c: [CX - 9, -18], r: 2.5 },
        ],
      },
    ],
  },
  'single-arm-pushdown': {
    start: sapuStart,
    end: sapuEnd,
    prop: 'handle',
    oneHand: true,
    tempo: 1.1,
    views: [
      { view: 'side', cable: [84, -12], scenery: [{ kind: 'dot', c: [84, -12], r: 2.5 }, { kind: 'line', a: [90, -18], b: [90, 95] }] },
      { view: 'front', cable: [CX + 7, -12], scenery: [{ kind: 'dot', c: [CX + 7, -12], r: 2.5 }] },
    ],
  },
  'single-arm-cable-curl': {
    start: saccStart,
    end: saccEnd,
    prop: 'handle',
    oneHand: true,
    tempo: 1.1,
    views: [
      { view: 'side', cable: [90, 91], scenery: [{ kind: 'dot', c: [90, 91], r: 2.5 }, { kind: 'line', a: [95, 40], b: [95, 95] }] },
      { view: 'front', cable: [CX + 9, 91], scenery: [{ kind: 'dot', c: [CX + 9, 91], r: 2.5 }] },
    ],
  },
  'concentration-curl': {
    start: ccuStart,
    end: ccuEnd,
    prop: 'dumbbell',
    tempo: 1.2,
    oneHand: true,
    views: [
      // From the front: the elbow sits inside the thigh, which the side view can't show.
      { view: 'front', scenery: [{ kind: 'box', x: CX - 11, y: 82, w: 22, h: 13 }] },
      { view: 'side', scenery: [{ kind: 'bench', a: [26, 82], b: [52, 82] }] },
    ],
  },
  'single-arm-lateral-raise': { start: salrStart, end: salrEnd, prop: 'dumbbell', oneHand: true, arc: true, tempo: 1.2, views: [FRONT] },
  'cable-lateral-raise': {
    start: clrStart,
    end: clrEnd,
    prop: 'handle',
    oneHand: true,
    arc: true,
    tempo: 1.2,
    views: [{ view: 'front', cable: CLR_PULLEY, scenery: [{ kind: 'dot', c: CLR_PULLEY, r: 2.5 }, { kind: 'line', a: [CLR_PULLEY[0] - 6, 20], b: [CLR_PULLEY[0] - 6, 95] }] }],
  },
  plank: { start: plank, end: plank, prop: 'none', views: [SIDE] },
  'dead-bug': { start: dbStart, end: dbEnd, prop: 'none', arc: true, tempo: 1.6, views: [SIDE] },
  // ───── Chunk 5 ─────
  'close-grip-lat-pulldown': {
    start: cgPdStart,
    end: cgPdEnd,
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
  'machine-lat-pulldown': leverPulldown({
    startHand: [50, 2],
    endHand: off(sh(pdHip, -14), 8, 5),
    startTorso: -8,
    endTorso: -14,
    handW: [19, 19],
    elbows: [1, 0.8, -0.5],
  }),
  'wide-pulldown-plate-loaded': leverPulldown({
    startHand: [50, 2],
    endHand: off(sh(pdHip, -14), 8, 4),
    startTorso: -8,
    endTorso: -14,
    handW: [22, 22],
    elbows: [1, 0.7, -0.5],
  }),
  'front-pulldown-plate-loaded': leverPulldown({
    startHand: [52, 2],
    endHand: off(sh(pdHip, -8), 9, 6),
    startTorso: -5,
    endTorso: -8,
    handW: [11, 11],
    elbows: [0.3, 0.9, 0.5],
    grip: 'neutral',
  }),
  'single-arm-front-pulldown-plate-loaded': leverPulldown({
    startHand: [52, 2],
    endHand: off(sh(pdHip, -12), 4, 8),
    startTorso: -8,
    endTorso: -12,
    handW: [10, 12],
    elbows: [0.3, 1, -0.4],
    oneHand: true,
    freeHand: SAPD_THIGH,
    freeHandW: 7,
    pivotDist: 66,
  }),
  'pendlay-row': { start: prStart, end: prEnd, prop: 'barbell', tempo: 1.1, views: [SIDE] },
  'seal-row': { start: srStart, end: srEnd, prop: 'barbell', tempo: 1.1, views: [{ view: 'side', scenery: srScene }] },
  'inverted-row': {
    start: irStart,
    end: irEnd,
    prop: 'none',
    tempo: 1.2,
    views: [
      {
        view: 'side',
        scenery: [
          { kind: 'dot', c: IR_BAR, r: 2.2 },
          { kind: 'line', a: IR_BAR, b: [IR_BAR[0], 95] },
        ],
      },
    ],
  },
  'plate-loaded-chest-supported-row': {
    start: plCsStart,
    end: plCsEnd,
    prop: 'handle',
    tempo: 1.2,
    views: [
      {
        view: 'side',
        lever: PL_CS_PIVOT,
        scenery: [
          ...csScene,
          { kind: 'dot', c: PL_CS_PIVOT, r: 2.5 },
          { kind: 'line', a: PL_CS_PIVOT, b: [PL_CS_PIVOT[0], 95] },
        ],
      },
    ],
  },
  'plate-loaded-chest-press': machineChestPressFigure,
  'smith-incline-press': {
    start: smithIncTop,
    end: smithIncBottom,
    prop: 'barbell',
    views: [
      { view: 'side', scenery: [...incScene, { kind: 'line', a: [SMITH_INC_X + 3, -2], b: [SMITH_INC_X + 3, 95] }] },
      {
        view: 'front',
        scenery: [
          { kind: 'box', x: CX - 7, y: 71, w: 14, h: 24 },
          { kind: 'line', a: [CX - 31, -2], b: [CX - 31, 95] },
          { kind: 'line', a: [CX + 31, -2], b: [CX + 31, 95] },
        ],
      },
    ],
  },
  'machine-incline-press': {
    start: mipStart,
    end: mipEnd,
    prop: 'handle',
    views: [
      {
        view: 'side',
        lever: MIP_PIVOT,
        scenery: [
          { kind: 'bench', a: [42, 70], b: [64, 70] },
          { kind: 'line', a: behind(mipHip, MIP_T, 5), b: behind(off(mipSh, -1.7, -8), MIP_T, 5) },
          { kind: 'dot', c: MIP_PIVOT, r: 2.5 },
          { kind: 'line', a: MIP_PIVOT, b: [MIP_PIVOT[0], 95] },
        ],
      },
    ],
  },
  'incline-push-up': { start: ipuTop, end: ipuBottom, prop: 'none', tempo: 1.1, views: [{ view: 'side', scenery: [{ kind: 'box', ...IPU_BOX }] }] },
  'high-to-low-cable-fly': {
    start: htlStart,
    end: htlEnd,
    prop: 'handle',
    arc: true,
    tempo: 1.3,
    views: [
      {
        view: 'front',
        cable: [CX + 48, HTL_PULLEY_Y],
        cable2: [CX - 48, HTL_PULLEY_Y],
        scenery: [
          { kind: 'line', a: [CX + 52, -16], b: [CX + 52, 95] },
          { kind: 'line', a: [CX - 52, -16], b: [CX - 52, 95] },
          { kind: 'dot', c: [CX + 48, HTL_PULLEY_Y], r: 2.2 },
          { kind: 'dot', c: [CX - 48, HTL_PULLEY_Y], r: 2.2 },
        ],
      },
    ],
  },
  'low-to-high-cable-fly': {
    start: lthStart,
    end: lthEnd,
    prop: 'handle',
    arc: true,
    tempo: 1.3,
    views: [
      {
        view: 'front',
        cable: [CX + 48, LTH_PULLEY_Y],
        cable2: [CX - 48, LTH_PULLEY_Y],
        scenery: [
          { kind: 'line', a: [CX + 52, 20], b: [CX + 52, 95] },
          { kind: 'line', a: [CX - 52, 20], b: [CX - 52, 95] },
          { kind: 'dot', c: [CX + 48, LTH_PULLEY_Y], r: 2.2 },
          { kind: 'dot', c: [CX - 48, LTH_PULLEY_Y], r: 2.2 },
        ],
      },
    ],
  },
  'incline-dumbbell-fly': {
    start: incFlyTop,
    end: incFlyBottom,
    prop: 'dumbbell',
    arc: true,
    tempo: 1.4,
    views: [
      { view: 'front', scenery: [{ kind: 'box', x: CX - 7, y: 71, w: 14, h: 24 }] },
      { view: 'side', scenery: incScene },
    ],
  },
  'standing-dumbbell-press': { start: stdpStart, end: stdpEnd, prop: 'dumbbell', views: [FRONT, SIDE] },
  'smith-overhead-press': {
    start: smithOhpStart,
    end: smithOhpEnd,
    prop: 'barbell',
    views: [
      {
        view: 'front',
        scenery: [
          { kind: 'line', a: [CX - 31, -18], b: [CX - 31, 95] },
          { kind: 'line', a: [CX + 31, -18], b: [CX + 31, 95] },
        ],
      },
      { view: 'side', scenery: [{ kind: 'line', a: [SMITH_OHP_X + 3, -18], b: [SMITH_OHP_X + 3, 95] }] },
    ],
  },
  'seated-lateral-raise': {
    start: slrSeatStart,
    end: slrSeatEnd,
    prop: 'dumbbell',
    arc: true,
    tempo: 1.2,
    views: [{ view: 'front', scenery: [{ kind: 'box', x: CX - 10, y: 71, w: 20, h: 24 }] }],
  },
  'barbell-shrug': { start: bshStart, end: bshEnd, prop: 'barbell', tempo: 0.9, views: [FRONT, SIDE] },
  'rope-hammer-curl': {
    start: rhcStart,
    end: rhcEnd,
    prop: 'handle',
    tempo: 1.1,
    views: [
      { view: 'side', cable: [90, 91], scenery: [{ kind: 'dot', c: [90, 91], r: 2.5 }, { kind: 'line', a: [95, 40], b: [95, 95] }] },
      { view: 'front', cable: [CX, 91], scenery: [{ kind: 'dot', c: [CX, 91], r: 2.5 }] },
    ],
  },
  'spider-curl': { start: spStart, end: spEnd, prop: 'dumbbell', tempo: 1.1, views: [{ view: 'side', scenery: spScene }] },
  'dumbbell-preacher-curl': { start: pcStart, end: pcEnd, prop: 'dumbbell', tempo: 1.1, views: [{ view: 'side', scenery: pcScene }] },
  'rope-pushdown': {
    start: rpStart,
    end: rpEnd,
    prop: 'handle',
    tempo: 1.1,
    views: [
      { view: 'front', cable: [CX, -12], scenery: [{ kind: 'dot', c: [CX, -12], r: 2.5 }] },
      { view: 'side', cable: [84, -12], scenery: [{ kind: 'dot', c: [84, -12], r: 2.5 }, { kind: 'line', a: [90, -18], b: [90, 95] }] },
    ],
  },
  'dumbbell-skull-crusher': { start: scTop, end: scBottom, prop: 'dumbbell', grip: 'neutral', tempo: 1.2, views: flatScene() },
  'pendulum-squat': {
    start: hsTop,
    end: hsBottom,
    prop: 'pad',
    loadAt: 'shoulder',
    tempo: 1.4,
    views: [
      {
        view: 'side',
        lever: psPivot,
        scenery: [
          ...hsScene,
          { kind: 'dot', c: psPivot, r: 2.5 },
          { kind: 'line', a: psPivot, b: [psPivot[0], 95] },
        ],
      },
    ],
  },
  'dumbbell-romanian-deadlift': { start: rdlTop, end: rdlBottom, prop: 'dumbbell', tempo: 1.5, views: [SIDE, FRONT] },
  'glute-bridge': { start: gbStart, end: gbEnd, prop: 'barbell', loadAt: 'hip', tempo: 1.3, views: [SIDE] },
  'smith-hip-thrust': {
    start: shtStart,
    end: shtEnd,
    prop: 'barbell',
    loadAt: 'hip',
    tempo: 1.3,
    views: [
      {
        view: 'side',
        scenery: [
          { kind: 'box', x: 18, y: 61, w: 22, h: 34 },
          { kind: 'line', a: [SMITH_HT_X, 20], b: [SMITH_HT_X, 95] },
        ],
      },
    ],
  },
  'hanging-knee-raise': {
    start: hkrHang,
    end: hkrTop,
    prop: 'none',
    ground: false,
    tempo: 1.2,
    views: [{ view: 'side', scenery: [{ kind: 'dot', c: [62, BAR_Y], r: 2.2 }] }],
  },
  'lying-leg-raise': { start: llrStart, end: llrEnd, prop: 'none', legArc: true, tempo: 1.4, views: [SIDE] },
};

/** Every exercise that has a figure. */
export const PILOT_FIGURES = Object.keys(FIGURES);

export function figureFor(exerciseId: string): Figure | null {
  if (!exerciseId.startsWith('seed:')) return null;
  return FIGURES[exerciseId.slice('seed:'.length)] ?? null;
}
