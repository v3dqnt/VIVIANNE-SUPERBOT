import { contrast, dark, light } from './palette';

test.each([['dark', dark], ['light', light]])('%s text reads on every surface', (_, p) => {
  for (const surface of [p.canvas, p.surface1, p.surface2, p.surface3, p.recess]) {
    for (const text of [p.ink, p.muted, p.subtle, p.accent, p.success, p.warning, p.danger, p.work, p.watch, p.time]) {
      expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test.each([['dark', dark], ['light', light]])('a %s switch shows its knob, on and off', (_, p) => {
  expect(contrast(p.knob, p.track)).toBeGreaterThanOrEqual(3);
  for (const row of [p.surface1, p.surface2]) {
    expect(contrast(p.track, row)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.subtle, row)).toBeGreaterThanOrEqual(3);
  }
});
