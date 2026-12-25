/** What the bot is doing, as its shards show it. */
export type ShardState = 'resting' | 'thinking' | 'running' | 'writing' | 'waiting';

export const COUNT = 6;
const TAU = Math.PI * 2;
const MID = 50;
const REACH = 46;

const ORDER: ShardState[] = ['resting', 'thinking', 'running', 'writing', 'waiting'];
/** How fast each state turns the ring, and how fast the light runs round it. */
const TURN = [0.05, 0.1, 0.3, 0, 0];
const LEAD = [0.35, 0.5, 2.2, 1.2, 0.4];

/** Where the movement has got to. `weights` say how much of each state shows, so changing state never jumps. */
export type Motion = { t: number; turn: number; lead: number; weights: number[] };

export function still(state: ShardState): Motion {
  'worklet';
  return { t: 1.2, turn: 0.3, lead: 1, weights: ORDER.map((s) => (s === state ? 1 : 0)) };
}

/** `dt` seconds later, easing toward `state`. */
export function step(from: Motion, state: ShardState, dt: number): Motion {
  'worklet';
  const near = 1 - Math.exp(-dt / 0.22);
  const weights = from.weights.map((w, i) => w + ((ORDER[i] === state ? 1 : 0) - w) * near);
  let turn = from.turn;
  let lead = from.lead;
  weights.forEach((w, i) => {
    turn += w * (TURN[i] ?? 0) * dt;
    lead += w * (LEAD[i] ?? 0) * dt;
  });
  return { t: from.t + dt, turn: turn % TAU, lead: lead % COUNT, weights };
}

export type ShardFrame = {
  /** All six shards as one outline. */
  body: string;
  /** Two faces to a shard, and how much light each one catches, 0 to 1. */
  faces: string[];
  light: number[];
};

type Pose = [joined: number, drift: number, size: number, length: number];

/**
 * How each state holds shard `i`. The desktop app's movement (`app/src/ui/shards.tsx`): thinking drifts apart and
 * together, running is a held sphere, writing blooms one blade after another, waiting is a half-closed bud. Resting is
 * this app's own: a sphere that barely breathes.
 */
function poses(t: number, i: number): Pose[] {
  'worklet';
  const wave = (speed: number) => 0.5 + 0.42 * (0.5 + 0.5 * Math.sin(t * speed + i * 0.95));
  const ease = (x: number) => x * x * (3 - 2 * x);
  const x = (t / 4.6) % 1;
  const joined =
    ease(0.5 - 0.5 * Math.cos(x * TAU)) * 0.92 + 0.07 * Math.sin(x * TAU * 2) * Math.sin(x * Math.PI);
  const breath = Math.sin(t * 1.2);
  const slow = Math.sin(t * 0.7);
  return [
    [0.86 + 0.05 * slow, 0.6, 0.93 + 0.02 * slow, wave(0.9)],
    [joined, 5 * Math.max(0, 1 - joined), 1, wave(0.9)],
    [0.94 + 0.03 * Math.sin(t * 1.5), 0, 0.98, wave(0.9)],
    [0, 0, 1, 0.3 + 0.7 * ease(Math.max(0, Math.sin(t * 2.6 - i * 1.05)))],
    [0.55 + 0.08 * breath, 0, 0.84 + 0.04 * breath, wave(0.6)],
  ];
}

export function shardFrame({ t, turn, lead, weights }: Motion): ShardFrame {
  'worklet';
  let body = '';
  const faces: string[] = [];
  const light: number[] = [];
  const lamp = -2.2 + 0.35 * Math.sin(t * 0.4);
  for (let i = 0; i < COUNT; i++) {
    const held = poses(t - i * 0.09, i);
    const blend = (part: 0 | 1 | 2 | 3) => held.reduce((sum, pose, k) => sum + pose[part] * (weights[k] ?? 0), 0);
    const joined = blend(0);
    const drift = blend(1);
    const reach = REACH * blend(2);
    const tip = reach * Math.min(1, blend(3));
    const base = (i / COUNT) * TAU + turn + (1 - Math.min(1, joined)) * 0.22 * Math.sin(t * 0.8 + i * 1.7);
    const half = 0.3 + 0.16 * (0.5 + 0.5 * Math.sin(t * 1.1 + i * 2.3));
    const inner = 7 + 5 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.3));
    const slice = Math.PI / COUNT;
    // A loose blade and a wedge of the sphere, corner for corner.
    const corner = (looseTurn: number, looseReach: number, wedgeTurn: number, wedgeReach: number) => {
      const along = (f: (angle: number) => number) =>
        MID +
        (1 - joined) * f(base + looseTurn) * looseReach +
        joined * f(base + wedgeTurn) * wedgeReach +
        drift * f(base);
      return `${along(Math.cos).toFixed(1)} ${along(Math.sin).toFixed(1)}`;
    };
    const root = corner(0, inner * 0.7, 0, 1.5);
    const end = corner(0, tip, 0, reach);
    const left = `L${corner(-half, tip * 0.55, -slice, reach)}L${corner(-half * 0.5, tip * 0.82, -slice / 2, reach)}`;
    const right = `L${corner(half * 0.5, tip * 0.82, slice / 2, reach)}L${corner(half, tip * 0.55, slice, reach)}`;
    body += `M${root}${left}L${end}${right}Z`;
    faces.push(`M${root}${left}L${end}Z`, `M${root}L${end}${right}Z`);
    const gap = Math.abs((i - lead + COUNT * 2) % COUNT);
    const hot = Math.max(0, 1 - Math.min(gap, COUNT - gap) / 1.3);
    for (const side of [-1.15, 1.15]) {
      const facing = 0.5 + 0.5 * Math.cos(base + side - lamp);
      light.push(Math.min(1, 0.1 + 0.72 * facing * facing + 0.4 * hot * (side < 0 ? 1 : 0.45)));
    }
  }
  return { body, faces, light };
}
