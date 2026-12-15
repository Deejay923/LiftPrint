/**
 * A stick-figure rig for the exercise animations (src/components/ExerciseAnimation.tsx).
 *
 * The figure is solved in 3D and then drawn from the side, the front or behind, so one pair of
 * poses gives every camera angle. A pose places the hips, the torso lean, and where the hands and
 * feet are; elbows and knees are solved with two-bone inverse kinematics, pointing toward a pole
 * direction. That keeps feet planted and hands on the bar between poses, so a figure can't drift
 * or stretch. The animation blends a start and an end pose.
 *
 * Every function that runs per frame is a Reanimated worklet ('worklet' directive) so the figure
 * is drawn on the UI thread. They are plain functions too, so Jest and the preview script can call
 * them.
 *
 * Units: ground at y = 95, y grows downward. Angles in degrees.
 * - Pose points are side-view [x, y]: x = forward (the way the figure faces).
 * - 3D points are [lateral, y, forward]; lateral is + on the near side (the one nearest the
 *   camera in the side view) and − on the far side. The body is mirror-symmetric unless a pose
 *   gives the far hand or foot its own target.
 * No imports on purpose: scripts/render-figures.mts runs this file directly with Node.
 */

export type V = [number, number];
/** [lateral, y, forward]. */
export type V3 = [number, number, number];

export interface Pose {
  /** Hip joint (the midpoint between the hips), side view. */
  hip: V;
  /** Torso lean from upright: 0 = standing tall, 90 = bent forward flat, −90 = lying on your back (head toward −x). */
  torso: number;
  /** Head tilt relative to the torso, + = chin down/forward. */
  neck?: number;
  /** Near hand (wrist) target, side view. */
  hand: V;
  /** Far hand target; defaults to the near one (seen from the side, a pair overlaps). */
  hand2?: V;
  /** How far each hand is from the midline. Default SHOULDER_W: the arms move straight forward and back. */
  handW?: number;
  /**
   * The far hand's distance from the midline; defaults to `handW`. Negative crosses the midline.
   * For one-arm moves seen from the front or back, where the free hand stays put.
   */
  handW2?: number;
  /** Near ankle target, side view. */
  foot: V;
  /** Far ankle target; defaults to the near one. */
  foot2?: V;
  /** How far each foot is from the midline. Default HIP_W. */
  footW?: number;
  /** Foot angle: 0 = flat, pointing forward; −40 = up on the toes. */
  toe?: number;
  /** The far foot's angle; defaults to `toe`. */
  toe2?: number;
  /** Which way the elbows bend, in the side view: 1 = clockwise from the shoulder→hand line (default), −1 = the other way. */
  elbow?: number;
  /** Which way the elbows point, as [out, down, forward]. Overrides `elbow`; use it when the elbows flare out. */
  elbowPole?: V3;
  /**
   * Pins the elbow toward this point instead of solving it (curls, pushdowns: the upper arm stays
   * still and only the forearm moves). The hand then points at `hand` from the elbow.
   */
  elbowAt?: V;
  /** How far a pinned elbow is from the midline. Default SHOULDER_W. */
  elbowW?: number;
  /** Which way the knees bend: −1 = forward (default), 1 = backward (kneeling, leg curls). */
  knee?: number;
  /** The far knee's bend direction; defaults to `knee`. */
  knee2?: number;
  /** Which way the knees point, as [out, down, forward]. Overrides `knee` and `knee2`. */
  kneePole?: V3;
  /**
   * Pins the knee toward this point instead of solving it (leg extensions, leg curls: the thigh
   * stays still and only the shin moves). The ankle then points at `foot` from the knee.
   */
  kneeAt?: V;
  /** Lifts the shoulder joints this far up along the spine (shrugs); the base of the neck stays put. Default 0. */
  shrug?: number;
}

/**
 * `pad`: a roller pad seen end-on (leg extension, leg curl, calf machine shoulder pads).
 * `kneePad`: a flat pad under the knees and shins that moves with them (assisted pull-up); use loadAt 'knee'.
 * `wheel`: an ab wheel at the hands; put the hands WHEEL_R above the floor so it rolls on it.
 */
export type Prop = 'barbell' | 'dumbbell' | 'kettlebell' | 'handle' | 'bar' | 'platform' | 'pad' | 'kneePad' | 'wheel' | 'none';
export type LoadAt = 'hand' | 'shoulder' | 'hip' | 'foot' | 'chest' | 'knee';
export type ViewName = 'side' | 'front' | 'back';

export type Scenery =
  /** A pad from `a` to `b` (bench, seat, back rest), with a leg to the ground at each end. */
  | { kind: 'bench'; a: V; b: V; legs?: boolean }
  /** A box or platform. */
  | { kind: 'box'; x: number; y: number; w: number; h: number }
  /** A thin line: machine frame, pull-up bar. */
  | { kind: 'line'; a: V; b: V }
  /** A small circle: pull-up bar seen end-on, pulley, pivot. */
  | { kind: 'dot'; c: V; r: number };

/** One camera angle of a figure, with the scenery as seen from there (screen coordinates). */
export interface FigureView {
  view: ViewName;
  scenery?: Scenery[];
  /** A cable runs from here to the load. */
  cable?: V;
  /**
   * Front and back views: a second cable, to the far hand (`cable` then runs to the near hand).
   * For two pulleys, as in a cable fly. In the front view the near hand is on the right.
   */
  cable2?: V;
  /** A machine arm pivots here and holds the load. */
  lever?: V;
}

export interface Figure {
  start: Pose;
  end: Pose;
  prop: Prop;
  /** Where the weight sits; defaults to the hand. */
  loadAt?: LoadAt;
  /** The camera angles; the first is shown first. */
  views: FigureView[];
  /** Seconds for one way (start → end). Default 1.3. */
  tempo?: number;
  /** Draw the floor line. Default true; off for hanging moves. */
  ground?: boolean;
  /**
   * The hands swing around the shoulders (raises) instead of moving in a straight line, so a
   * straight arm stays straight all the way through.
   */
  arc?: boolean;
  /**
   * The near foot swings around the hip (a free leg floating back) instead of moving in a straight
   * line, so a straight leg stays straight all the way through.
   */
  legArc?: boolean;
  /** Palms facing in (hammer grip): dumbbells are drawn upright in the front and back views. */
  grip?: 'neutral';
  /**
   * One-arm moves: from the front and back, the weight, handle and cable are on the near hand only
   * (the free hand holds nothing). The side view already does this when `hand2` is set.
   */
  oneHand?: boolean;
}

export interface FigurePaths {
  far: string;
  near: string;
  head: string;
  cable: string;
  propStroke: string;
  propFill: string;
}

export const LIMB = { upperArm: 18, forearm: 17, thigh: 23, shin: 22, torso: 30, neck: 4, headR: 6, foot: 7 } as const;
export const GROUND_Y = 95;
/** Half the shoulder width and half the hip width. */
export const SHOULDER_W = 8;
export const HIP_W = 4.5;
/** Where the midline is drawn in the front and back views. */
export const FRONT_CX = 60;
/** Side view: far-side limbs are this much behind (up-left) the near ones, for a sense of depth. */
const DEPTH: V = [-1.6, -1.2];
/** Front view: half the length of a barbell. */
const BAR_HALF = 27;
/** Radius of the ab wheel prop. */
export const WHEEL_R = 4.5;

const RAD = Math.PI / 180;

export function lerp(a: number, b: number, t: number): number {
  'worklet';
  return a + (b - a) * t;
}

function lerpV(a: V, b: V, t: number): V {
  'worklet';
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}

function lerp3(a: V3, b: V3, t: number): V3 {
  'worklet';
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function add3(a: V3, b: V3): V3 {
  'worklet';
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub3(a: V3, b: V3): V3 {
  'worklet';
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale3(a: V3, k: number): V3 {
  'worklet';
  return [a[0] * k, a[1] * k, a[2] * k];
}

function dot3(a: V3, b: V3): number {
  'worklet';
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function len3(a: V3): number {
  'worklet';
  return Math.sqrt(dot3(a, a));
}

/** Ease in and out, so each rep slows at the top and bottom. */
export function ease(t: number): number {
  'worklet';
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** A direction in the side plane, `angleFromUp` degrees forward of straight up, as [0, y, forward]. */
function dir3(angleFromUp: number, len: number): V3 {
  'worklet';
  return [0, -Math.cos(angleFromUp * RAD) * len, Math.sin(angleFromUp * RAD) * len];
}

/** The shoulder midpoint for a pose, as a side-view point. */
function shoulderOf(p: Pose): V {
  'worklet';
  return [p.hip[0] + Math.sin(p.torso * RAD) * LIMB.torso, p.hip[1] - Math.cos(p.torso * RAD) * LIMB.torso];
}

/** Swings a hand around the shoulder from a to b, keeping its distance from the shoulder on an even blend. */
function arcHand(aHand: V, aW: number, aSh: V, bHand: V, bW: number, bSh: V, sh: V, t: number): { hand: V; w: number } {
  'worklet';
  const oa: V3 = [aW - SHOULDER_W, aHand[1] - aSh[1], aHand[0] - aSh[0]];
  const ob: V3 = [bW - SHOULDER_W, bHand[1] - bSh[1], bHand[0] - bSh[0]];
  const la = len3(oa) || 1;
  const lb = len3(ob) || 1;
  const d = lerp3(scale3(oa, 1 / la), scale3(ob, 1 / lb), t);
  const o = scale3(d, lerp(la, lb, t) / (len3(d) || 1));
  return { hand: [sh[0] + o[2], sh[1] + o[1]], w: SHOULDER_W + o[0] };
}

/** Swings the near foot around the hip from a to b, keeping its distance from the hip on an even blend. */
function arcFoot(a: Pose, b: Pose, hip: V, t: number): V {
  'worklet';
  const oa: V = [a.foot[0] - a.hip[0], a.foot[1] - a.hip[1]];
  const ob: V = [b.foot[0] - b.hip[0], b.foot[1] - b.hip[1]];
  const la = Math.hypot(oa[0], oa[1]) || 1;
  const lb = Math.hypot(ob[0], ob[1]) || 1;
  const d: V = [lerp(oa[0] / la, ob[0] / lb, t), lerp(oa[1] / la, ob[1] / lb, t)];
  const k = lerp(la, lb, t) / (Math.hypot(d[0], d[1]) || 1);
  return [hip[0] + d[0] * k, hip[1] + d[1] * k];
}

export function blendPose(a: Pose, b: Pose, t: number, arc = false, legArc = false): Pose {
  'worklet';
  const p: Pose = {
    hip: lerpV(a.hip, b.hip, t),
    torso: lerp(a.torso, b.torso, t),
    neck: lerp(a.neck ?? 0, b.neck ?? 0, t),
    hand: lerpV(a.hand, b.hand, t),
    hand2: lerpV(a.hand2 ?? a.hand, b.hand2 ?? b.hand, t),
    handW: lerp(a.handW ?? SHOULDER_W, b.handW ?? SHOULDER_W, t),
    foot: lerpV(a.foot, b.foot, t),
    foot2: lerpV(a.foot2 ?? a.foot, b.foot2 ?? b.foot, t),
    footW: lerp(a.footW ?? HIP_W, b.footW ?? HIP_W, t),
    toe: lerp(a.toe ?? 0, b.toe ?? 0, t),
    toe2: lerp(a.toe2 ?? a.toe ?? 0, b.toe2 ?? b.toe ?? 0, t),
    elbow: t < 0.5 ? (a.elbow ?? 1) : (b.elbow ?? 1),
    elbowPole: a.elbowPole || b.elbowPole ? lerp3(a.elbowPole ?? b.elbowPole!, b.elbowPole ?? a.elbowPole!, t) : undefined,
    elbowAt: a.elbowAt && b.elbowAt ? lerpV(a.elbowAt, b.elbowAt, t) : undefined,
    elbowW: lerp(a.elbowW ?? SHOULDER_W, b.elbowW ?? SHOULDER_W, t),
    knee: t < 0.5 ? (a.knee ?? -1) : (b.knee ?? -1),
    knee2: t < 0.5 ? (a.knee2 ?? a.knee ?? -1) : (b.knee2 ?? b.knee ?? -1),
    kneePole: a.kneePole || b.kneePole ? lerp3(a.kneePole ?? b.kneePole!, b.kneePole ?? a.kneePole!, t) : undefined,
    kneeAt: a.kneeAt && b.kneeAt ? lerpV(a.kneeAt, b.kneeAt, t) : undefined,
    shrug: lerp(a.shrug ?? 0, b.shrug ?? 0, t),
  };
  if (a.handW2 != null || b.handW2 != null) {
    p.handW2 = lerp(a.handW2 ?? a.handW ?? SHOULDER_W, b.handW2 ?? b.handW ?? SHOULDER_W, t);
  }
  if (legArc) {
    p.foot = arcFoot(a, b, p.hip, t);
    // No separate far foot: both legs swing together (hanging leg raise).
    if (a.foot2 == null && b.foot2 == null) p.foot2 = p.foot;
  }
  if (arc) {
    const aSh = shoulderOf(a);
    const bSh = shoulderOf(b);
    const sh = shoulderOf(p);
    const aW = a.handW ?? SHOULDER_W;
    const bW = b.handW ?? SHOULDER_W;
    const h = arcHand(a.hand, aW, aSh, b.hand, bW, bSh, sh, t);
    p.hand = h.hand;
    p.handW = h.w;
    if (p.handW2 != null) {
      const h2 = arcHand(a.hand2 ?? a.hand, a.handW2 ?? aW, aSh, b.hand2 ?? b.hand, b.handW2 ?? bW, bSh, sh, t);
      p.hand2 = h2.hand;
      p.handW2 = h2.w;
    } else {
      p.hand2 = arcHand(a.hand2 ?? a.hand, aW, aSh, b.hand2 ?? b.hand, bW, bSh, sh, t).hand;
    }
  }
  return p;
}

/**
 * Two-bone IK in 3D: the middle joint (elbow, knee) for a chain from `a` reaching for `b`, bent
 * toward `pole`. An out-of-reach target straightens the limb toward it.
 */
export function solveJoint3(a: V3, b: V3, l1: number, l2: number, pole: V3): V3 {
  'worklet';
  const d = sub3(b, a);
  const raw = len3(d);
  const dist = Math.min(l1 + l2 - 0.001, Math.max(Math.abs(l1 - l2) + 0.001, raw));
  const u: V3 = raw > 1e-6 ? scale3(d, 1 / raw) : [0, 1, 0];
  let w = sub3(pole, scale3(u, dot3(pole, u)));
  if (len3(w) < 1e-6) w = Math.abs(u[1]) < 0.9 ? sub3([0, 1, 0], scale3(u, u[1])) : sub3([0, 0, 1], scale3(u, u[2]));
  w = scale3(w, 1 / len3(w));
  const cosA = Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  return add3(a, scale3(add3(scale3(u, cosA), scale3(w, sinA)), l1));
}

/**
 * The 2D version, for a chain in the side plane. `bend` picks the side: with y down, −1 puts a
 * knee in front of a standing leg.
 */
export function solveJoint(a: V, b: V, l1: number, l2: number, bend: number): V {
  'worklet';
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const n = Math.sqrt(dx * dx + dy * dy) || 1;
  const j = solveJoint3([0, a[1], a[0]], [0, b[1], b[0]], l1, l2, [0, (bend * dx) / n, (-bend * dy) / n]);
  return [j[2], j[1]];
}

/** The end of a limb after its joint: from the joint toward the target, at full length. */
function reach3(joint: V3, target: V3, len: number): V3 {
  'worklet';
  const d = sub3(target, joint);
  const n = len3(d) || 1;
  return add3(joint, scale3(d, len / n));
}

/** The pole for a limb on one side: an explicit [out, down, forward], or the side-view bend direction. */
function poleFor(explicit: V3 | undefined, bend: number, from: V3, to: V3, side: number): V3 {
  'worklet';
  if (explicit) return [explicit[0] * side, explicit[1], explicit[2]];
  const dz = to[2] - from[2];
  const dy = to[1] - from[1];
  const n = Math.sqrt(dz * dz + dy * dy) || 1;
  return [0, (bend * dz) / n, (-bend * dy) / n];
}

export interface Limbs3 {
  shoulder: V3;
  elbow: V3;
  hand: V3;
  hip: V3;
  knee: V3;
  ankle: V3;
  toe: V3;
}

export interface Joints3 {
  hipC: V3;
  neck: V3;
  head: V3;
  /** Near side (+ lateral). */
  near: Limbs3;
  /** Far side (− lateral). */
  far: Limbs3;
}

/**
 * `shift` moves the hand and foot targets in the side plane. The side view draws the far limbs
 * nudged back by DEPTH; shifting their targets by −DEPTH first keeps the far hand on the bar and
 * the far foot on the floor.
 */
function solveSide(p: Pose, neck: V3, side: number, shift: V = [0, 0]): Limbs3 {
  'worklet';
  const L = LIMB;
  const near = side > 0;
  const shoulder: V3 = add3([SHOULDER_W * side, neck[1], neck[2]], dir3(p.torso, p.shrug ?? 0));
  const hip: V3 = [HIP_W * side, p.hip[1], p.hip[0]];
  const h = near ? p.hand : (p.hand2 ?? p.hand);
  const hw = near ? p.handW : (p.handW2 ?? p.handW);
  const handT: V3 = [(hw ?? SHOULDER_W) * side, h[1] + shift[1], h[0] + shift[0]];
  let elbow: V3;
  if (p.elbowAt) {
    elbow = reach3(shoulder, [(p.elbowW ?? SHOULDER_W) * side, p.elbowAt[1], p.elbowAt[0]], L.upperArm);
  } else {
    elbow = solveJoint3(shoulder, handT, L.upperArm, L.forearm, poleFor(p.elbowPole, p.elbow ?? 1, shoulder, handT, side));
  }
  const hand = reach3(elbow, handT, L.forearm);
  const f = near ? p.foot : (p.foot2 ?? p.foot);
  const footT: V3 = [(p.footW ?? HIP_W) * side, f[1] + shift[1], f[0] + shift[0]];
  const bend = near ? (p.knee ?? -1) : (p.knee2 ?? p.knee ?? -1);
  const knee = p.kneeAt
    ? reach3(hip, [(p.footW ?? HIP_W) * side, p.kneeAt[1], p.kneeAt[0]], L.thigh)
    : solveJoint3(hip, footT, L.thigh, L.shin, poleFor(p.kneePole, bend, hip, footT, side));
  const ankle = reach3(knee, footT, L.shin);
  const toeA = ((near ? p.toe : (p.toe2 ?? p.toe)) ?? 0) * RAD;
  const toe: V3 = [ankle[0], ankle[1] - Math.sin(toeA) * L.foot, ankle[2] + Math.cos(toeA) * L.foot];
  return { shoulder, elbow, hand, hip, knee, ankle, toe };
}

/** Solves every joint for a pose, in 3D. `forSide` solves the far limbs for drawing in the side view. */
export function solve3D(p: Pose, forSide = false): Joints3 {
  'worklet';
  const hipC: V3 = [0, p.hip[1], p.hip[0]];
  const neck = add3(hipC, dir3(p.torso, LIMB.torso));
  const head = add3(neck, dir3(p.torso + (p.neck ?? 0), LIMB.neck + LIMB.headR));
  return { hipC, neck, head, near: solveSide(p, neck, 1), far: solveSide(p, neck, -1, forSide ? [-DEPTH[0], -DEPTH[1]] : [0, 0]) };
}

/** A 3D point on screen for a view. In the side view, far-side points are nudged back for depth. */
export function project(v: V3, view: ViewName, farSide = false): V {
  'worklet';
  if (view === 'front') return [FRONT_CX + v[0], v[1]];
  if (view === 'back') return [FRONT_CX - v[0], v[1]];
  return farSide ? [v[2] + DEPTH[0], v[1] + DEPTH[1]] : [v[2], v[1]];
}

/** Where the load sits, in 3D (the near hand for a load held in the hands). */
export function loadPoint3(j: Joints3, at: LoadAt, torsoDeg: number): V3 {
  'worklet';
  if (at === 'shoulder') return add3(j.neck, dir3(torsoDeg - 90, 2.5)); // on the upper back, just behind the neck
  if (at === 'hip') return add3(j.hipC, dir3(torsoDeg + 90, 4)); // across the hips, in front
  if (at === 'chest') return add3(j.neck, add3(dir3(torsoDeg + 90, 5), dir3(torsoDeg + 180, 6)));
  if (at === 'foot') return j.near.ankle;
  if (at === 'knee') return j.near.knee;
  return j.near.hand;
}

/** In the front or back view, is the weight hidden behind the body? */
export function propBehind(fig: Figure, view: ViewName): boolean {
  'worklet';
  const onBack = fig.loadAt === 'shoulder';
  if (view === 'front') return onBack;
  if (view === 'back') return !onBack;
  return false;
}

function n1(x: number): string {
  'worklet';
  return (Math.round(x * 10) / 10).toString();
}

function seg(a: V, b: V): string {
  'worklet';
  return `M${n1(a[0])},${n1(a[1])} L${n1(b[0])},${n1(b[1])} `;
}

function chain(points: V[]): string {
  'worklet';
  let s = '';
  for (let i = 0; i < points.length; i++) s += `${i === 0 ? 'M' : 'L'}${n1(points[i][0])},${n1(points[i][1])} `;
  return s;
}

function rect(x: number, y: number, w: number, h: number): string {
  'worklet';
  return `M${n1(x)},${n1(y)} h${n1(w)} v${n1(h)} h${n1(-w)} Z `;
}

/** A circle as a path (two arcs), so a whole layer can be one <Path>. */
export function circlePath(c: V, r: number): string {
  'worklet';
  return `M${n1(c[0] - r)},${n1(c[1])} a${n1(r)},${n1(r)} 0 1,0 ${n1(2 * r)},0 a${n1(r)},${n1(r)} 0 1,0 ${n1(-2 * r)},0 `;
}

/** The blended pose and its joints at time t (0 = start pose, 1 = end pose). */
export function poseAt(fig: Figure, t: number, view: ViewName = 'front'): { pose: Pose; j: Joints3 } {
  'worklet';
  const pose = blendPose(fig.start, fig.end, ease(t), fig.arc === true, fig.legArc === true);
  return { pose, j: solve3D(pose, view === 'side') };
}

/** The figure at time t (0 = start pose, 1 = end pose) from one camera angle, as path strings per layer. */
export function drawFigure(fig: Figure, view: FigureView, t: number): FigurePaths {
  'worklet';
  const v = view.view;
  const { pose: p, j } = poseAt(fig, t, v);
  const P = (pt: V3, farSide = false): V => project(pt, v, farSide);
  const N = j.near;
  const F = j.far;

  let far = '';
  let near = '';
  if (v === 'side') {
    far += chain([P(F.shoulder, true), P(F.elbow, true), P(F.hand, true)]);
    far += chain([P(F.hip, true), P(F.knee, true), P(F.ankle, true), P(F.toe, true)]);
    near += seg(P(j.hipC), P(j.neck));
    near += chain([P(N.hip), P(N.knee), P(N.ankle), P(N.toe)]);
    near += chain([P(N.shoulder), P(N.elbow), P(N.hand)]);
  } else {
    const neckTop = P(j.neck);
    near += chain([P(F.hip), P(N.hip)]) + seg(P(j.hipC), [neckTop[0], neckTop[1] - 2]);
    // Shrugging: the shoulders rise either side of the neck, so the line bends up into a V.
    near += p.shrug ? chain([P(F.shoulder), neckTop, P(N.shoulder)]) : chain([P(F.shoulder), P(N.shoulder)]);
    near += chain([P(N.shoulder), P(N.elbow), P(N.hand)]) + chain([P(F.shoulder), P(F.elbow), P(F.hand)]);
    near += chain([P(N.hip), P(N.knee), P(N.ankle), P(N.toe)]) + chain([P(F.hip), P(F.knee), P(F.ankle), P(F.toe)]);
  }
  const head = circlePath(P(j.head), LIMB.headR);

  const at = fig.loadAt ?? 'hand';
  const load3 = loadPoint3(j, at, p.torso);
  let cable = '';
  let propStroke = '';
  let propFill = '';

  if (v !== 'side') {
    // Facing the camera: the load spans both hands (or both shoulders).
    const hn = P(N.hand);
    const hf = P(F.hand);
    const one = fig.oneHand === true;
    const c: V = one ? hn : at === 'hand' ? [(hn[0] + hf[0]) / 2, (hn[1] + hf[1]) / 2] : P(load3);
    if (view.cable && view.cable2) cable += seg(view.cable, hn) + seg(view.cable2, hf);
    else if (view.cable) cable += seg(view.cable, c);
    if (view.lever) propStroke += seg(view.lever, c);
    switch (fig.prop) {
      case 'barbell':
        propStroke += seg([c[0] - BAR_HALF, c[1]], [c[0] + BAR_HALF, c[1]]);
        propFill += rect(c[0] - BAR_HALF + 1, c[1] - 9, 3.5, 18) + rect(c[0] + BAR_HALF - 4.5, c[1] - 9, 3.5, 18);
        break;
      case 'dumbbell':
        for (const h of one ? [hn] : [hn, hf]) {
          if (fig.grip === 'neutral') {
            propStroke += seg([h[0], h[1] - 3.5], [h[0], h[1] + 3.5]);
            propFill += circlePath([h[0], h[1] - 4], 2.8) + circlePath([h[0], h[1] + 4], 2.8);
          } else {
            propStroke += seg([h[0] - 3.5, h[1]], [h[0] + 3.5, h[1]]);
            propFill += circlePath([h[0] - 4, h[1]], 2.8) + circlePath([h[0] + 4, h[1]], 2.8);
          }
        }
        break;
      case 'bar': {
        const lo = Math.min(hn[0], hf[0]) - 3;
        const hi = Math.max(hn[0], hf[0]) + 3;
        propStroke += seg([lo, c[1]], [hi, c[1]]);
        break;
      }
      case 'handle':
        propFill += circlePath(hn, 1.8) + (one ? '' : circlePath(hf, 1.8));
        break;
      case 'kettlebell':
        propFill += circlePath([c[0], c[1] + 4], 4.5);
        break;
      case 'pad':
        // On the knees or feet: a pad on each leg (hip abduction, adduction).
        if (at === 'knee') propStroke += circlePath(P(N.knee), 2.5) + circlePath(P(F.knee), 2.5);
        else if (at === 'foot') propStroke += circlePath(P(N.ankle), 2.5) + circlePath(P(F.ankle), 2.5);
        else propStroke += circlePath(c, 2.5);
        break;
      case 'wheel':
        // Edge-on: the handle across the hands and the tyre under it.
        propStroke += seg([Math.min(hn[0], hf[0]) - 2, c[1]], [Math.max(hn[0], hf[0]) + 2, c[1]]);
        propStroke += seg([c[0], c[1] - WHEEL_R], [c[0], c[1] + WHEEL_R]);
        break;
      case 'kneePad': {
        const kn = P(N.knee);
        const kf = P(F.knee);
        propStroke += seg([Math.min(kn[0], kf[0]) - 5, kn[1] + 4.5], [Math.max(kn[0], kf[0]) + 5, kn[1] + 4.5]);
        break;
      }
      case 'platform': {
        const an = P(N.ankle);
        const af = P(F.ankle);
        propStroke += seg([Math.min(an[0], af[0]) - 5, an[1] + 2], [Math.max(an[0], af[0]) + 5, an[1] + 2]);
        break;
      }
    }
    return { far, near, head, cable, propStroke, propFill };
  }

  const load = P(load3);
  if (view.cable) cable += seg(view.cable, load);
  if (view.lever) propStroke += seg(view.lever, load);
  switch (fig.prop) {
    case 'barbell':
      // Seen from the side: a plate, with the bar's end as a dot.
      propFill += circlePath(load, 9);
      break;
    case 'dumbbell':
      propStroke += seg([load[0] - 3.5, load[1]], [load[0] + 3.5, load[1]]);
      propFill += circlePath([load[0] - 4, load[1]], 2.8) + circlePath([load[0] + 4, load[1]], 2.8);
      if (fig.start.hand2 == null) {
        // The far hand's dumbbell peeks out behind.
        const l2 = at === 'hand' ? P(F.hand, true) : load;
        propFill += circlePath([l2[0] - 4, l2[1]], 2.4) + circlePath([l2[0] + 4, l2[1]], 2.4);
      }
      break;
    case 'kettlebell':
      propFill += circlePath([load[0], load[1] + 4], 4.5);
      propStroke += seg([load[0] - 2, load[1]], [load[0] + 2, load[1]]);
      break;
    case 'handle':
      propStroke += seg([load[0], load[1] - 2.5], [load[0], load[1] + 2.5]);
      break;
    case 'bar':
      propStroke += seg([load[0] - 6, load[1]], [load[0] + 6, load[1]]);
      break;
    case 'pad':
      // A ring, drawn over the limb it presses on.
      propStroke += circlePath(load, 2.5);
      break;
    case 'wheel':
      propStroke += circlePath(load, WHEEL_R);
      break;
    case 'kneePad':
      // Under the knee and the shin, which runs back from it.
      propStroke += seg([load[0] - 24, load[1] + 4.5], [load[0] + 4, load[1] + 4.5]);
      break;
    case 'platform':
      // A 45° sled: the plate under the feet runs perpendicular to the rail.
      propStroke += seg([load[0] - 3, load[1] - 9], [load[0] + 9, load[1] + 3]);
      break;
  }
  return { far, near, head, cable, propStroke, propFill };
}

/** Static scenery (benches, boxes, frames) as one stroke path and one fill path. */
export function drawScenery(view: FigureView): { stroke: string; fill: string } {
  'worklet';
  let stroke = '';
  let fill = '';
  for (const s of view.scenery ?? []) {
    if (s.kind === 'bench') {
      stroke += seg(s.a, s.b);
      if (s.legs !== false) {
        const lo = Math.max(s.a[1], s.b[1]);
        stroke += seg([s.a[0] + 3, s.a[1] + 2], [s.a[0] + 3, GROUND_Y]);
        stroke += seg([s.b[0] - 3, s.b[1] + 2], [s.b[0] - 3, Math.max(GROUND_Y, lo)]);
      }
    } else if (s.kind === 'box') {
      fill += rect(s.x, s.y, s.w, s.h);
    } else if (s.kind === 'line') {
      stroke += seg(s.a, s.b);
    } else if (s.kind === 'dot') {
      fill += circlePath(s.c, s.r);
    }
  }
  return { stroke, fill };
}

/**
 * The box the whole animation fits in from one camera angle, as an SVG viewBox [x, y, w, h]:
 * every joint at several points of the rep, plus scenery, with padding. Worked out once per view
 * (not a worklet).
 */
export function figureBounds(fig: Figure, view: FigureView, pad = 6): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const take = (v: V, r = 0) => {
    x0 = Math.min(x0, v[0] - r);
    y0 = Math.min(y0, v[1] - r);
    x1 = Math.max(x1, v[0] + r);
    y1 = Math.max(y1, v[1] + r);
  };
  const v = view.view;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const { pose, j } = poseAt(fig, t, v);
    for (const [limbs, farSide] of [
      [j.near, false],
      [j.far, true],
    ] as const) {
      for (const pt of Object.values(limbs)) take(project(pt, v, farSide));
    }
    take(project(j.head, v), LIMB.headR);
    const load = project(loadPoint3(j, fig.loadAt ?? 'hand', pose.torso), v);
    if (v === 'side') take(load, fig.prop === 'barbell' ? 9 : fig.prop === 'wheel' ? WHEEL_R : 4);
    else if (fig.prop === 'barbell') {
      const c = (fig.loadAt ?? 'hand') === 'hand' ? project(j.near.hand, v)[1] : load[1];
      take([FRONT_CX - BAR_HALF, c - 9]);
      take([FRONT_CX + BAR_HALF, c + 9]);
    } else take(load, 4);
  }
  for (const s of view.scenery ?? []) {
    if (s.kind === 'bench' || s.kind === 'line') {
      take(s.a);
      take(s.b);
    } else if (s.kind === 'box') {
      take([s.x, s.y]);
      take([s.x + s.w, s.y + s.h]);
    } else take(s.c, s.r);
  }
  if (view.cable) take(view.cable);
  if (view.cable2) take(view.cable2);
  if (view.lever) take(view.lever);
  if (fig.ground !== false) take([x0, GROUND_Y + 1]);
  x0 -= pad;
  y0 -= pad;
  x1 += pad;
  y1 += pad;
  // Keep a steady 6:5 frame so figures don't jump in size between exercises.
  let w = x1 - x0;
  let h = y1 - y0;
  if (w / h < 1.2) {
    const nw = h * 1.2;
    x0 -= (nw - w) / 2;
    w = nw;
  } else {
    const nh = w / 1.2;
    y0 -= (nh - h) / 2;
    h = nh;
  }
  return [x0, y0, w, h];
}
