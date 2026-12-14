import type { Figure, FigureView, Pose, V, V3 } from '@/lib/figure';

/**
 * Animated movement diagrams, by seed slug (see src/lib/figure.ts for the rig and units).
 * Each figure blends a start and an end pose. Exercises without one show their written steps
 * and the "Watch how" button instead.
 *
 * Stage 3b pilot: 15 common lifts, to be checked by eye before the rest are drawn.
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
};

/** The pilot set, for the review note in the app. */
export const PILOT_FIGURES = Object.keys(FIGURES);

export function figureFor(exerciseId: string): Figure | null {
  if (!exerciseId.startsWith('seed:')) return null;
  return FIGURES[exerciseId.slice('seed:'.length)] ?? null;
}
