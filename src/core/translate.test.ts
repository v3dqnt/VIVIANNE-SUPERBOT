import { codeOf } from '../logic/language';
import { assistant } from './assistant';
import { fakeDeps } from './fakes';

const last = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads.find((t) => t.id === bot.world().current)!.messages.at(-1)!;

test('a language is found by its code, its name or its own name', () => {
  expect(codeOf('Tamil')).toBe('ta-IN');
  expect(codeOf('ta-IN')).toBe('ta-IN');
  expect(codeOf('ta')).toBe('ta-IN');
  expect(codeOf('मराठी')).toBe('mr-IN');
  expect(codeOf(' english ')).toBe('en-IN');
  expect(codeOf('Klingon')).toBe('');
  expect(codeOf('')).toBe('');
});

test('asked to translate, it uses the translator and gives back what came of it', async () => {
  const asked: [string, string, string | undefined][] = [];
  const { deps, asked: thought } = fakeDeps([{ calls: [['translate', { text: 'Where is the station?', to: 'Tamil' }]] }, 'Done.']);
  const mind = deps.sarvam()!;
  const sarvam = Object.assign(Object.create(mind) as typeof mind, {
    translate: async (text: string, to: string, from?: string) => {
      asked.push([text, to, from]);
      return 'நிலையம் எங்கே?';
    },
  });
  const bot = await assistant({ ...deps, sarvam: () => sarvam });
  await bot.send({ text: 'Translate "Where is the station?" to Tamil' });
  expect(asked).toEqual([['Where is the station?', 'ta-IN', undefined]]);
  expect(last(bot).steps).toEqual([{ text: 'Translation into Tamil', failed: false }]);
  expect(JSON.stringify(thought[1]!.talk)).toContain('நிலையம் எங்கே?');
});

test('a language it does not know is told to the model, and nothing is sent', async () => {
  const { deps } = fakeDeps([{ calls: [['translate', { text: 'Hello', to: 'Klingon' }]] }, 'I cannot.']);
  const bot = await assistant(deps);
  await bot.send({ text: 'Translate hello to Klingon' });
  expect(last(bot).steps).toEqual([{ text: 'Translation into Klingon', failed: true }]);
});
