/** What the bot is doing, as its shards show it. */
export type ShardState = 'resting' | 'thinking' | 'running' | 'writing' | 'waiting';

const ORDER: ShardState[] = ['resting', 'thinking', 'running', 'writing', 'waiting'];
const TAU = Math.PI * 2;
const MID = 50;
const REACH = 46;

type Point = [x: number, y: number];
/** One of the small triangles: which ring it is in, where it points from the middle, and its corners from its own middle. */
type Shard = { ring: 0 | 1 | 2; angle: number; at: Point; corners: Point[] };

/** A hexagon of six equilateral triangles, each of them four smaller ones. They all have the same size. */
function hexagon(): Shard[] {
  const out: Shard[] = [];
  const corner = (k: number, reach: number): Point => [MID + reach * Math.cos((k / 6) * TAU - TAU / 4), MID + reach * Math.sin((k / 6) * TAU - TAU / 4)];
  const add = (ring: Shard['ring'], all: Point[]) => {
    const at: Point = [all.reduce((sum, p) => sum + p[0], 0) / 3, all.reduce((sum, p) => sum + p[1], 0) / 3];
    out.push({ ring, at, angle: Math.atan2(at[1] - MID, at[0] - MID), corners: all.map(([x, y]): Point => [x - at[0], y - at[1]]) });
  };
  for (let k = 0; k < 6; k++) {
    const [a, b, p, q] = [corner(k, REACH), corner(k + 1, REACH), corner(k, REACH / 2), corner(k + 1, REACH / 2)];
    const m: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    add(0, [[MID, MID], p, q]);
    add(1, [p, q, m]);
    add(2, [p, a, m]);
    add(2, [q, m, b]);
  }
  return out;
}
export const SHARDS = hexagon();
export const COUNT = SHARDS.length;

/** Where the movement has got to. `weights` say how much of each state shows, so changing state never jumps. */
export type Motion = { t: number; weights: number[] };

export function still(state: ShardState): Motion {
  'worklet';
  return { t: 0, weights: ORDER.map((s) => (s === state ? 1 : 0)) };
}

/** `dt` seconds later, easing toward `state`. */
export function step(from: Motion, state: ShardState, dt: number): Motion {
  'worklet';
  const near = 1 - Math.exp(-dt / 0.25);
  return { t: from.t + dt, weights: from.weights.map((w, i) => w + ((ORDER[i] === state ? 1 : 0) - w) * near) };
}

/** How large a shard is, and how much of the ink it takes, both 0 to 1. */
type Pose = [size: number, light: number];
/** At rest the inner hexagon is brightest and the star round it darkest, so the triangles read as triangles. */
const LIGHT = [0.95, 0.34, 0.66];

/** How each state holds a shard. All but running go by ring alone, so the six sides always match; running has two. */
function poses(t: number, ring: number, angle: number): Pose[] {
  'worklet';
  const base = LIGHT[ring] ?? 0;
  const wave = (speed: number, lag: number) => 0.5 + 0.5 * Math.sin(t * speed - ring * lag);
  const breath = wave(1.1, 0);
  const star = ring === 1 ? wave(1.9, 0) : 1 - wave(1.9, 0);
  const sweep = Math.cos(angle - t * 2.1) ** 6;
  const out = wave(3.4, 1.5);
  return [
    [0.9, base * (0.92 + 0.08 * breath)],
    [0.68 + 0.22 * star, 0.24 + 0.62 * star],
    [0.9, 0.2 + 0.75 * sweep],
    [0.78 + 0.12 * out, 0.22 + 0.7 * out],
    ring === 2 ? [0.42, 0.3] : [0.9, base * (0.6 + 0.4 * wave(2, 0))],
  ];
}

export type ShardFrame = { shapes: string[]; light: number[] };

export function shardFrame({ t, weights }: Motion): ShardFrame {
  'worklet';
  const shapes: string[] = [];
  const light: number[] = [];
  for (const { ring, angle, at, corners } of SHARDS) {
    let size = 0;
    let lit = 0;
    poses(t, ring, angle).forEach(([s, l], k) => {
      size += s * (weights[k] ?? 0);
      lit += l * (weights[k] ?? 0);
    });
    shapes.push(`M${corners.map(([x, y]) => `${(at[0] + x * size).toFixed(2)} ${(at[1] + y * size).toFixed(2)}`).join('L')}Z`);
    light.push(lit);
  }
  return { shapes, light };
}
