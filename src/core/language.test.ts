import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { assistant } from './assistant';
import { fakeDeps } from './fakes';
import { readFile } from './files';
import { sarvam } from './sarvam';

test('spoken to, it is told the chosen language, and its reply says which it is in', async () => {
  const { deps, asked } = fakeDeps(['नमस्कार', 'Hello'], { language: () => 'mr-IN' });
  const bot = await assistant(deps);
  await expect(bot.send({ text: 'Hi', aloud: true })).resolves.toMatchObject({ text: 'नमस्कार', language: 'mr-IN' });
  expect(JSON.stringify(asked[0]!.talk)).toContain('Reply in Marathi, in its own script');
  // Typed to, it writes back in their own language.
  await bot.send({ text: 'Hi' });
  expect(JSON.stringify(asked[1]!.talk)).not.toContain('Reply in Marathi');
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
