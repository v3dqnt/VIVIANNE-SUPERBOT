import { COUNT, shardFrame, type ShardState, step, still } from './shards';

const STATES: ShardState[] = ['resting', 'thinking', 'running', 'writing', 'waiting'];
const points = (shape: string) => shape.slice(1, -1).split('L').map((p) => p.split(' ').map(Number) as [number, number]);
const sides = (shape: string) => {
  const p = points(shape);
  return p.map(([x, y], i) => Math.hypot(x - p[(i + 1) % 3]![0], y - p[(i + 1) % 3]![1]));
};

function* frames(state: ShardState) {
  let motion = still('resting');
  for (let i = 0; i < 200; i++) {
    motion = step(motion, state, 0.05);
    yield shardFrame(motion);
  }
}

test.each(STATES)('%s is made of equilateral triangles, inside the picture, and the six sides match', (state) => {
  for (const { shapes, light } of frames(state)) {
    expect(shapes).toHaveLength(COUNT);
    for (const shape of shapes) {
      const [a = 0, b = 0, c = 0] = sides(shape);
      expect(Math.max(a, b, c) - Math.min(a, b, c)).toBeLessThan(0.04);
      for (const [x, y] of points(shape)) expect(Math.min(x, y, 100 - x, 100 - y)).toBeGreaterThan(3);
    }
    for (const l of light) expect(l >= 0 && l <= 1).toBe(true);
    // Four shards to a side. A sixth of a turn on, everything is the same, and for running half a turn on.
    const on = state === 'running' ? 12 : 4;
    light.forEach((l, i) => expect(l).toBeCloseTo(light[(i + on) % COUNT]!, 1));
    shapes.forEach((s, i) => expect(sides(s)[0]).toBeCloseTo(sides(shapes[(i + 4) % COUNT]!)[0]!, 1));
  }
});

test('changing what it does never jumps', () => {
  let motion = still('resting');
  let before = shardFrame(motion).light;
  for (let i = 0; i < 300; i++) {
    motion = step(motion, STATES[Math.floor(i / 60)]!, 0.033);
    const { light } = shardFrame(motion);
    light.forEach((l, k) => expect(Math.abs(l - before[k]!)).toBeLessThan(0.2));
    before = light;
  }
});
