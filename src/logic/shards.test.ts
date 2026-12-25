import { type Motion, shardFrame, type ShardState, step, still } from './shards';

const corners = (motion: Motion) => (shardFrame(motion).body.match(/-?[\d.]+/g) ?? []).map(Number);

test('no change of state makes a corner jump, even when one interrupts another', () => {
  const plan: [ShardState, number][] = [
    ['resting', 60], ['thinking', 2], ['writing', 50], ['resting', 3], ['waiting', 40], ['running', 5], ['thinking', 90], ['resting', 60],
  ];
  let motion = still('resting');
  let before = corners(motion);
  let furthest = 0;
  for (const [state, frames] of plan) {
    for (let i = 0; i < frames; i++) {
      motion = step(motion, state, 1 / 30);
      const now = corners(motion);
      now.forEach((x, k) => (furthest = Math.max(furthest, Math.abs(x - (before[k] ?? 0)))));
      before = now;
    }
  }
  // The sheet is 100 across.
  expect(furthest).toBeLessThan(9);
});

test('every state draws twelve lit faces inside its sheet, however long it runs', () => {
  for (const state of ['resting', 'thinking', 'running', 'writing', 'waiting'] as const) {
    let motion = still(state);
    for (let i = 0; i < 300; i++) motion = step(motion, state, 0.37);
    const { faces, light } = shardFrame(motion);
    expect(faces).toHaveLength(12);
    for (const x of corners(motion)) expect(x > -2 && x < 102).toBe(true);
    for (const l of light) expect(l > 0 && l <= 1).toBe(true);
  }
});
