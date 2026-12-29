import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { full, LANGUAGES, voiceOf } from '../logic/language';
import { assistant } from './assistant';
import { fakeDeps } from './fakes';
import { readFile } from './files';
import { sarvam } from './sarvam';
import { inLanguage, written } from './tongue';

test('spoken to, it is told the chosen language, and its reply says which it is in', async () => {
  const { deps, asked } = fakeDeps(['नमस्कार', 'Hello'], { language: () => 'mr-IN' });
  const bot = await assistant(deps);
  await expect(bot.send({ text: 'Hi', aloud: true })).resolves.toMatchObject({ text: 'नमस्कार', language: 'mr-IN' });
  expect(JSON.stringify(asked[0]!.talk)).toContain('Reply in Marathi, in its own script');
  // Typed to, it writes in the chosen one too.
  await bot.send({ text: 'Hi' });
  expect(JSON.stringify(asked[1]!.talk)).toContain('Reply in Marathi');
});

test('in a conversation that was in other languages, the chosen one is said again beside the request', async () => {
  const { deps, asked } = fakeDeps(['ఒకటి', 'രണ്ട്'], { language: () => 'ml-IN' });
  const bot = await assistant(deps);
  await bot.send({ text: 'One' });
  await bot.send({ text: 'Two' });
  expect(asked[0]!.talk.at(-1)!.content).toBe('One');
  expect(asked[1]!.talk.at(-1)!.content).toMatch(/^Two\n\n\(Reply in Malayalam/);
  // It is for the model: the conversation keeps what they wrote.
  expect(bot.world().threads[0]!.messages.filter((m) => m.from === 'you').map((m) => m.text)).toEqual(['One', 'Two']);
});

test('an empty reply is asked for once more', async () => {
  const { deps, asked } = fakeDeps(['', 'Drink water.']);
  await expect((await assistant(deps)).send({ text: 'A tip?' })).resolves.toMatchObject({ text: 'Drink water.' });
  expect(asked).toHaveLength(2);
  const silent = fakeDeps(['', '']);
  await expect((await assistant(silent.deps)).send({ text: 'A tip?' })).resolves.toMatchObject({ text: 'I have nothing to add.' });
});

test('a reply that is not in English is translated from what it is in, and left alone when it is there already', async () => {
  const { asked, mind } = api();
  await expect(written(mind, 'అవును, సరే.', 'ur-IN')).resolves.toMatchObject({ done: true });
  expect(asked[0]!.body).toMatchObject({ source_language_code: 'te-IN', target_language_code: 'ur-IN' });
  await expect(written(mind, 'جی ہاں، ٹھیک ہے۔', 'ur-IN')).resolves.toEqual({ text: 'جی ہاں، ٹھیک ہے۔', done: true });
  expect(asked).toHaveLength(1);
});

test('a long text is translated in parts, in order', async () => {
  const sent: { input: string; target_language_code: string }[] = [];
  const fetch = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as (typeof sent)[number];
    sent.push(body);
    return new Response(JSON.stringify({ translated_text: `<${body.input.slice(0, 5)}>` }), { status: 200 });
  }) as typeof globalThis.fetch;
  const text = `First. ${'More words here. '.repeat(80)}`;
  await expect(sarvam({ key: 'k', fetch }).translate(text, 'ta-IN')).resolves.toMatch(/^<First> </);
  expect(sent.length).toBeGreaterThan(1);
  expect(sent.every((s) => s.input.length <= 1000 && s.target_language_code === 'ta-IN')).toBe(true);
});

test('an Office file is read on the phone, without sending it anywhere', async () => {
  const none = {} as Parameters<typeof readFile>[0];
  const file = (name: string, bytes = new Uint8Array(readFileSync(join(__dirname, '../logic/documents/samples', name)))) => ({ name, size: bytes.length, bytes: async () => bytes });
  await expect(readFile(none, file('sample.xlsx'), '')).resolves.toContain('| 2 | Venue | 9 Jan 2027 |');
  await expect(readFile(none, file('sample.pptx'), '')).resolves.toContain('# Slide 1');
  await expect(readFile(none, file('sample.docx'), '')).resolves.toContain('Virupaksha');
  await expect(readFile(none, file('old.doc', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), '')).resolves.toContain('cannot be read on the phone');
  await expect(readFile(none, file('broken.docx', new Uint8Array([0x50, 0x4b, 3, 4, 9, 9])), '')).resolves.toContain('cannot be read on the phone');
});

/** Sarvam's translator and voice, standing in: what it was asked for is kept. */
function api(fails = false) {
  const asked: { path: string; body: Record<string, string> }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, string>;
    const path = new URL(url).pathname;
    asked.push({ path, body });
    if (fails) return new Response('{}', { status: 500 });
    return new Response(JSON.stringify(path === '/translate' ? { translated_text: `[${body.target_language_code}] ${body.input}` } : { audios: ['abc'] }), { status: 200 });
  }) as typeof globalThis.fetch;
  return { asked, mind: sarvam({ key: 'k', fetch }) };
}

test('each language is translated by a model that covers it, and only a voice there is gets asked', async () => {
  for (const { code } of LANGUAGES.filter((l) => l.code !== 'en-IN')) {
    const { asked, mind } = api();
    await mind.translate('Your work is done.', code, 'en-IN');
    expect(asked[0]!.body).toMatchObject(full(code) ? { model: 'mayura:v1', source_language_code: 'auto' } : { model: 'sarvam-translate:v1', source_language_code: 'en-IN', target_language_code: code, mode: 'formal' });
    expect(await mind.speak('Hello', code)).toBe(full(code) ? 'abc' : null);
    await expect(mind.speak('Hello', voiceOf(code))).resolves.toBe('abc');
  }
});

test('male and female choices select supported speakers for each voice language', async () => {
  for (const code of ['en-IN', 'hi-IN', 'ta-IN', 'ml-IN']) {
    const { asked, mind } = api();
    await mind.speak('Hello', code, 'male');
    await mind.speak('Hello', code, 'female');
    const voices = asked.filter((call) => call.path === '/text-to-speech').map((call) => call.body);
    expect(voices).toHaveLength(2);
    expect(voices[0]).toMatchObject({ model: 'bulbul:v3', language_code: code });
    expect(voices[1]).toMatchObject({ model: 'bulbul:v3', language_code: code });
    expect(voices[0]!.speaker).not.toBe(voices[1]!.speaker);
  }
});

test('a language the model does not write is written in English and translated, and a failure says so', async () => {
  for (const fails of [false, true]) {
    const { asked, mind } = api(fails);
    const { deps, asked: thought } = fakeDeps(['Your work is **done**.'], { language: () => 'as-IN' });
    const bot = await assistant({ ...deps, sarvam: () => ({ ...deps.sarvam()!, translate: mind.translate }) });
    await bot.send({ text: 'Done?' });
    const reply = bot.world().threads[0]!.messages.at(-1)!;
    expect(JSON.stringify(thought[0]!.talk)).toContain('translated into Assamese');
    expect(reply.text).toBe(fails ? 'Your work is **done**.\n\n(I could not put this into Assamese just now.)' : '[as-IN] Your work is **done**.');
    expect(reply.aloud).toBe(fails ? undefined : 'as-IN');
    expect(asked.length).toBeGreaterThan(0);
  }
});

test('a call in a language with no voice is heard, written in it, and said in the one that stands in', async () => {
  const { asked, mind } = api();
  const { deps } = fakeDeps(['It is done.'], { language: () => 'sat-IN' });
  const fake = { ...deps.sarvam()!, translate: async () => 'ᱠᱟᱹᱢᱤ ᱦᱩᱭ ᱮᱱᱟ', hear: async () => ({ text: 'ᱦᱩᱭ ᱮᱱᱟ?', language: 'sat-IN' }) };
  const bot = await assistant({ ...deps, sarvam: () => fake });
  const reply = (await bot.send({ text: '', voice: { uri: 'x', ms: 900 }, aloud: true })) as { text: string; language?: string };
  expect(reply).toMatchObject({ text: 'ᱠᱟᱹᱢᱤ ᱦᱩᱭ ᱮᱱᱟ', language: 'sat-IN' });
  const [words, language] = await inLanguage(mind, reply.text, 'sat-IN', reply.language);
  expect([language, words.startsWith('[en-IN] ')]).toEqual(['en-IN', true]);
  expect(asked.at(-1)!.body).toMatchObject({ source_language_code: 'sat-IN', target_language_code: 'en-IN', model: 'sarvam-translate:v1' });
  await expect(mind.speak(words, language)).resolves.toBe('abc');
  // Without the translator nothing is asked of a voice that is not there, and the call goes on.
  const down = api(true).mind;
  const [same, still] = await inLanguage(down, 'ᱦᱩᱭ ᱮᱱᱟ', 'sat-IN');
  await expect(down.speak(same, still)).resolves.toBeNull();
});

test('an English reply is translated before a chosen voice says it, also when it was to be in that language', async () => {
  for (const [chosen, voice] of [['hi-IN', 'hi-IN'], ['ur-IN', 'hi-IN']] as const) {
    const { asked, mind } = api();
    await inLanguage(mind, `Your work for ${chosen} is done.`, chosen, chosen);
    expect(asked.map((a) => a.body.target_language_code)).toEqual([voice]);
  }
});
