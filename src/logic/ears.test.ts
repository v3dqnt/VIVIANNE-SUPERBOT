import { ears, QUIET_MS } from './ears';
import { languageOf } from './language';

/** Loudness every 100 ms; when it takes them to be done, or `null`. */
function run(levels: number[]) {
  const ear = ears();
  const at = levels.findIndex((db, i) => ear.hear(db, 1000 + i * 100));
  return at < 0 ? null : at * 100;
}
const for_ = (ms: number, db: number) => Array.from({ length: ms / 100 }, () => db);

test('it ends after somebody spoke and stopped, not in a pause and not while nobody has spoken', () => {
  expect(run(for_(8000, -60))).toBeNull();
  const said = [...for_(1000, -60), ...for_(2000, -20), ...for_(700, -58), ...for_(1000, -18)];
  expect(run(said)).toBeNull();
  const end = run([...said, ...for_(3000, -60)])!;
  expect(end).toBeGreaterThanOrEqual(4700 + QUIET_MS - 100);
  expect(end).toBeLessThan(4700 + QUIET_MS + 300);
});

test('a knock is not speech, and a loud room is not either once it is known', () => {
  expect(run([...for_(500, -60), -10, ...for_(3000, -60)])).toBeNull();
  const fan = ears();
  let at = 0;
  for (const db of [...Array.from({ length: 60 }, (_, i) => -60 + i * 0.4), ...for_(4000, -37)]) expect(fan.hear(db, (at += 100))).toBe(false);
});

test('the language is told by the letters', () => {
  expect(['कल मिलते हैं', 'நாளை பார்ப்போம்', 'See you, Priya', 'Kal milte hain', 'मैं office जा रहा हूँ', ''].map(languageOf)).toEqual(['hi-IN', 'ta-IN', 'en-IN', 'en-IN', 'hi-IN', 'en-IN']);
});
