import type { Message } from '../client/types';
import { week } from './days';

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
const say = (from: 'you' | 'bot', when: number, more: Partial<Message> = {}): Message => ({ id: `${when}${from}`, from, text: 'x', at: when, ...more });

test('each day has what was talked about and done on it, newest first', () => {
  const step = (text: string, failed = false) => ({ text, failed });
  const days = week(
    {
      log: [{ id: 'l', at: at(25, 9), title: 'Snake', detail: 'Finished on PC.', state: 'done', thread: 't' }, { id: 'gone', at: at(10, 9), title: 'Old', detail: '', state: 'done' }],
      threads: [{
        id: 't', title: 'Games', at: 0, rev: 0,
        messages: [say('you', at(24, 23)), say('bot', at(25, 0)), say('you', at(25, 10)), say('bot', at(25, 11), { steps: ['a', 'b', 'c', 'd', 'a'].map((s) => step(s)).concat(step('broke', true)) }), say('bot', at(25, 12), { job: 'j', steps: [step('ran a test')] })],
      }],
    },
    at(25, 13),
  );
  expect(days).toHaveLength(7);
  expect(days.map((d) => d.did.length)).toEqual([0, 0, 0, 0, 0, 1, 2]);
  expect(days[6]!.did.map((d) => [d.title, d.detail])).toEqual([['Games', '1 message. a, b, c, and 1 more'], ['Snake', 'Finished on PC.']]);
  expect(days[5]!.did[0]).toMatchObject({ detail: '1 message', thread: 't' });
});
