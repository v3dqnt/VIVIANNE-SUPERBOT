import { assistant } from './assistant';
import { fakeDeps } from './fakes';

const bytes = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
const attached = (name: string, text: string) => ({ name, size: text.length, path: `files/${name}`, bytes: async () => bytes(text) });

test('what an attached document says reaches the model whole, even past the room for words', async () => {
  const fake = fakeDeps(['It says mango.']);
  const bot = await assistant(fake.deps);
  const long = `${'Filler line about nothing in particular.\n'.repeat(400)}The secret word is mango.`;
  expect(long.length).toBeGreaterThan(8000);
  await bot.send({ text: 'What is the secret word in this?', files: [attached('notes.txt', long)] });
  const talk = fake.asked[0]!.talk;
  const last = String(talk.at(-1)!.content);
  expect(last).toContain('What is the secret word in this?');
  expect(last).toContain('<outside source="notes.txt">');
  expect(last).toContain('The secret word is mango.');
  // It is told that the file is already read, not that files go to a computer.
  expect(String(talk[0]!.content)).toContain('Files they attach are already read for you');
  expect(String(talk[0]!.content)).not.toMatch(/files go to start_work/i);
});

test('a document read for an earlier message is cut, the latest one is not', async () => {
  const fake = fakeDeps(['First.', 'Second.']);
  const bot = await assistant(fake.deps);
  const long = (word: string) => `${'x'.repeat(9000)} ${word}`;
  await bot.send({ text: 'Read this', files: [attached('a.txt', long('apple'))] });
  await bot.send({ text: 'And this', files: [attached('b.txt', long('banana'))] });
  const all = fake.asked[1]!.talk.map((t) => String(t.content)).join('\n');
  expect(all).toContain('banana');
  expect(all).not.toContain('apple');
  expect(all).toContain('[The rest of what was read is left out here.]');
});
