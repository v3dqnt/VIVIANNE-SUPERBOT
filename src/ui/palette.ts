/** Colours from the desktop app's `DESIGN.md`: the dark values as listed there, the light ones by its
 * formulas from a brighter canvas, since a phone is read in daylight. */
export type Palette = {
  canvas: string;
  surface1: string;
  surface2: string;
  surface3: string;
  hairline: string;
  recess: string;
  ink: string;
  muted: string;
  subtle: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
  /** What a thing is, not how it stands: work being done, an eye kept on something, a time it was asked for. */
  work: string;
  watch: string;
  time: string;
  /** A switch that is on: what it runs in, and the knob. */
  track: string;
  knob: string;
};

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function mix(from: string, to: string, part: number): string {
  const b = channels(to);
  return `#${channels(from)
    .map((c, i) => Math.round(c + ((b[i] ?? 0) - c) * part).toString(16).padStart(2, '0'))
    .join('')}`;
}

export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r = 0, g = 0, bl = 0] = channels(hex).map((c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi = 0, lo = 0] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Moves `colour` toward `pole` until it reads at `floor` on every surface. */
function readable(colour: string, pole: string, surfaces: string[], floor: number): string {
  for (let part = 0; part < 1; part += 0.05) {
    const made = mix(colour, pole, part);
    if (surfaces.every((s) => contrast(made, s) >= floor)) return made;
  }
  return pole;
}

export const dark: Palette = {
  canvas: '#09090b',
  surface1: '#171719',
  surface2: '#1f1f21',
  surface3: '#262628',
  hairline: '#1f1f21',
  recess: '#111113',
  ink: '#f1f2f4',
  muted: '#c2c4c8',
  subtle: '#a9abb1',
  accent: '#d9dbde',
  success: '#6fbf8e',
  warning: '#f2c94c',
  danger: '#e5687a',
  work: '#85acec',
  watch: '#b7a2ea',
  time: '#6cc3b9',
  track: '#74777c',
  knob: '#f4f5f6',
};

function lightPalette(): Palette {
  const canvas = '#e4e6ea';
  const inkPole = '#0e0f11';
  const surface1 = mix(canvas, '#ffffff', 0.62);
  const surface2 = mix(canvas, inkPole, 0.087);
  const surface3 = mix(canvas, inkPole, 0.13);
  const recess = mix(canvas, inkPole, 0.04);
  const surfaces = [canvas, surface1, surface2, surface3, recess];
  const status = (c: string) => readable(c, inkPole, surfaces, 4.5);
  return {
    canvas,
    surface1,
    surface2,
    surface3,
    hairline: mix(canvas, inkPole, 0.12),
    recess,
    ink: mix(canvas, inkPole, 0.97),
    muted: readable(mix(canvas, inkPole, 0.875), inkPole, surfaces, 7),
    subtle: readable(mix(canvas, inkPole, 0.74), inkPole, surfaces, 5.5),
    accent: readable('#4a4c50', inkPole, surfaces, 4.5),
    success: status('#30d158'),
    warning: status('#ff9f0a'),
    danger: status('#ff453a'),
    work: status('#2f6fd6'),
    watch: status('#7a52c7'),
    time: status('#0f8479'),
    track: '#5b5f66',
    knob: '#ffffff',
  };
}

export const light = lightPalette();
