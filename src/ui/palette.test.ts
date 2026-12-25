import { contrast, dark, light } from './palette';

test.each([['dark', dark], ['light', light]])('%s text reads on every surface', (_, p) => {
  for (const surface of [p.canvas, p.surface1, p.surface2, p.surface3, p.recess]) {
    for (const text of [p.ink, p.muted, p.subtle, p.accent, p.success, p.warning, p.danger]) {
      expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
    }
  }
});
