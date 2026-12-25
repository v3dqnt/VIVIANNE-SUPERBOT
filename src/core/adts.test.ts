import { pieces } from './adts';

/** One AAC frame of 16 kHz: its header says how long it is, and it holds 1024 samples (64 ms). */
const frame = (size: number, fill: number) => {
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set([0xff, 0xf1, (1 << 6) | (8 << 2), (2 << 6) | (size >> 11), (size >> 3) & 255, ((size & 7) << 5) | 0x1f, 0xfc]);
  return bytes;
};
const joined = (all: Uint8Array[]) => Uint8Array.from(all.flatMap((b) => [...b]));

test('a long recording is cut between frames, and nothing is lost', () => {
  // 1000 frames are 64 seconds: three pieces of at most 28.
  const all = Array.from({ length: 1000 }, (_, i) => frame(20 + (i % 9), i % 200));
  const whole = joined(all);
  const cut = pieces(whole);
  expect(cut).toHaveLength(3);
  expect(joined(cut)).toEqual(whole);
  for (const piece of cut) expect([piece[0], piece[1]]).toEqual([0xff, 0xf1]);
  expect(cut[0]).toEqual(joined(all.slice(0, 437)));
});

test('a short recording, and one of another kind, stay whole', () => {
  const short = joined([frame(30, 1), frame(30, 2)]);
  expect(pieces(short)).toEqual([short]);
  const other = new Uint8Array(5000).fill(7);
  expect(pieces(other)).toEqual([other]);
});
