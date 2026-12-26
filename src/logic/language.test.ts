import { languageOf, needsTranslation, portions, SPOKEN, voiceFor } from './language';

test('a text is said in the language of its letters', () => {
  expect([languageOf('Hello'), languageOf('नमस्ते, OK'), languageOf('வணக்கம்')]).toEqual(['en-IN', 'hi-IN', 'ta-IN']);
  expect([voiceFor('Kaise ho?', 'hi-IN'), voiceFor('नमस्कार', 'mr-IN'), voiceFor('வணக்கம்', 'hi-IN'), voiceFor('Hi')]).toEqual(['hi-IN', 'mr-IN', 'ta-IN', 'en-IN']);
});

test('only what is not in the chosen language yet is translated', () => {
  expect(needsTranslation('Hello', '')).toBe(false);
  expect(needsTranslation('Hello', 'hi-IN')).toBe(true);
  expect(needsTranslation('नमस्ते', 'hi-IN')).toBe(false);
  expect(needsTranslation('नमस्ते', 'en-IN')).toBe(true);
  expect(needsTranslation('42', 'hi-IN')).toBe(false);
  // Marathi and Hindi share their letters.
  expect(needsTranslation('नमस्कार', 'mr-IN')).toBe(true);
  expect(needsTranslation('नमस्कार', 'mr-IN', 'mr-IN')).toBe(false);
  expect(needsTranslation('नमस्कार', 'hi-IN', 'mr-IN')).toBe(true);
});

test('a long text is cut where sentences end, and nothing is lost', () => {
  expect(portions('One two. Three four. Five', 12)).toEqual(['One two.', 'Three four.', 'Five']);
  expect(portions('abcdefghij', 4).join('')).toBe('abcdefghij');
  expect(portions('  ', 5)).toEqual([]);
  const long = 'यह एक वाक्य है। '.repeat(300);
  expect(portions(long, 900).every((p) => p.length <= 900)).toBe(true);
  expect(portions(long, 900).join(' ')).toBe(long.trim());
});

test('every language has its own name, once', () => {
  expect(new Set(SPOKEN.map((l) => l.code)).size).toBe(11);
});
