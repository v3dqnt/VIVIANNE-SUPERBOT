import { full, LANGUAGES, languageOf, needsTranslation, portions, rightToLeft, voiceFor, voiceOf } from './language';
import { inWords } from './reply';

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

const SCHEDULED = ['as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'od', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'];
const FULL = ['bn', 'en', 'gu', 'hi', 'kn', 'ml', 'mr', 'od', 'pa', 'ta', 'te'];

test('English and all 22 scheduled languages, each once, with what Sarvam covers as its documents list it', () => {
  const codes = LANGUAGES.map((l) => l.code.replace('-IN', ''));
  expect([...codes].sort()).toEqual([...SCHEDULED, 'en'].sort());
  expect(codes.filter((c) => full(`${c}-IN`)).sort()).toEqual(FULL);
  // Whatever is chosen, what is said aloud has a voice.
  for (const { code } of LANGUAGES) expect(full(voiceOf(code))).toBe(true);
  expect([voiceOf('mr-IN'), voiceOf('ur-IN'), voiceOf('as-IN'), voiceOf('sat-IN')]).toEqual(['mr-IN', 'hi-IN', 'en-IN', 'en-IN']);
  // Each script finds a language written in it.
  for (const { code, own, script } of LANGUAGES) expect(LANGUAGES.find((l) => l.code === languageOf(own))?.script).toBe(code === 'en-IN' ? 'latin' : script);
});

test('languages that share their letters are told apart where their own words or letters show', () => {
  const said = {
    'as-IN': 'আপোনাৰ কামটো হৈ গ’ল', 'bn-IN': 'আপনার কাজটি হয়ে গেছে', 'mr-IN': 'तुमचे काम झाले आहे', 'hi-IN': 'आपका काम हो गया है', 'ne-IN': 'तपाईंको काम भएको छ', 'mai-IN': 'अहाँक काज भऽ गेल अछि',
    'sa-IN': 'भवतः कार्यम् अस्ति', 'kok-IN': 'तुमचें काम जालां आनी म्हाका खबर आसा', 'ur-IN': 'آپ کا کام ہو گیا ہے', 'sd-IN': 'توهان جو ڪم ٿي ويو آهي ۽ سڀ ٺيڪ', 'ks-IN': 'تُہنٛز کٲم گٔیہِ مُکمل', 'sat-IN': 'ᱟᱢᱟᱜ ᱠᱟᱹᱢᱤ', 'mni-IN': 'ꯅꯍꯥꯛꯀꯤ ꯊꯕꯛ',
  };
  for (const [code, text] of Object.entries(said)) expect([code, languageOf(text)]).toEqual([code, code]);
  // A reply written in a chosen language counts where its letters allow it.
  expect(voiceFor('बर’ राव', 'brx-IN')).toBe('brx-IN');
  expect(needsTranslation('नमस्कार', 'kok-IN', 'kok-IN')).toBe(false);
});

test('what runs from right to left is known by most of its letters', () => {
  expect(['آپ کا کام', 'Gmail میں دو نئے پیغام ہیں', 'Two mails from علی', 'नमस्ते', '42'].map(rightToLeft)).toEqual([true, true, false, false, false]);
});

test('a reply keeps its shape when its words are put into another language', async () => {
  const sent: string[] = [];
  const out = await inWords('# Title\n\n- [ ] one thing\n2. two\n| a | 4 |\n|---|---|\n```js\nconst x = 1;\n```\nhttps://x.test/a\n> quoted', async (words) => {
    sent.push(words);
    return words.toUpperCase();
  });
  expect(out).toBe('# TITLE\n\n- [ ] ONE THING\n2. TWO\n| A | 4 |\n|---|---|\n```js\nconst x = 1;\n```\nhttps://x.test/a\n> QUOTED');
  expect(sent.sort()).toEqual(['Title', 'a', 'one thing', 'quoted', 'two']);
});

test('code and addresses are never given to the translator', async () => {
  const sent: string[] = [];
  const out = await inWords('Run `npm test` then see https://x.test/a_b or [the docs](https://x.test/d(1)) today.', async (words) => {
    sent.push(words);
    return words.toUpperCase();
  });
  expect(out).toBe('RUN `npm test` THEN SEE https://x.test/a_b OR [THE DOCS](https://x.test/d(1)) TODAY.');
  expect(sent.join(' ')).not.toMatch(/npm|https|x\.test/);
});

test('a language without a voice is what it was written as, whatever script came back', () => {
  expect(voiceFor('আপনার কাজ', 'mni-IN')).toBe('mni-IN');
  expect(needsTranslation('আপনার কাজ', 'en-IN', 'mni-IN')).toBe(true);
  expect(voiceFor('வணக்கம்', 'hi-IN')).toBe('ta-IN');
});
