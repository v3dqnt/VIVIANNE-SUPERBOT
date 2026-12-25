import type { Message } from '../client/types';
import { timesSaid, unsent } from './threads';
import type { Thread } from './world';

const said = (text: string, more: Partial<Message> = {}): Message => ({ id: text + Math.random(), from: 'you', at: 1, text, ...more });

test('what went to a computer’s conversation is not also sent to the account from here', () => {
  const thread = { id: 't', title: 't', at: 1, rev: 1, messages: [said('kept', { kept: true }), said('Go on', { there: 0 }), said('Mine')] } as Thread;
  expect(unsent(thread).map((m) => m.text)).toEqual(['Mine']);
});

test('the same words are counted, with the names of files after them, and not the ones on their way', () => {
  expect(timesSaid([said('yes'), said('yes\n\nAttached: a.txt'), said('yes', { from: 'bot' }), said('yes', { there: 1 }), said('no')], 'yes ')).toBe(2);
});
