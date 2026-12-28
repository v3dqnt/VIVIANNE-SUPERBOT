import { gunzipSync, strFromU8 } from 'fflate';

import type { Message } from '../client/types';
import { accountThreads, type Call, merge, timesSaid, unsent } from './threads';
import type { Thread } from './world';

const said = (text: string, more: Partial<Message> = {}): Message => ({ id: text + Math.random(), from: 'you', at: 1, text, ...more });

test('what went to a computer’s conversation is not also sent to the account from here', () => {
  const thread = { id: 't', title: 't', at: 1, rev: 1, messages: [said('kept', { kept: true }), said('Go on', { there: 0 }), said('Mine')] } as Thread;
  expect(unsent(thread).map((m) => m.text)).toEqual(['Mine']);
});

test('the same words are counted, with the names of files after them, and not the ones on their way', () => {
  expect(timesSaid([said('yes'), said('yes\n\nAttached: a.txt'), said('yes', { from: 'bot' }), said('yes', { there: 1 }), said('no'), said('yes please')], 'yes ')).toBe(2);
});

test('cards stay on the phone: none of one goes to the account, and they are still here after reading back', async () => {
  const cards: Message['cards'] = [{ kind: 'mail', app: 'gmail', items: [{ title: 'SECRET-SUBJECT', from: 'SECRET-SENDER', ids: { message: 'SECRET-ID' } }] }];
  const reply = said('Here it is', { id: 'r', from: 'bot', at: 2, cards });
  let sent = '';
  const call = (async (_: string, __: string, body?: unknown) => {
    sent = (body as { body: string }).body;
    return { rev: 1 };
  }) as Call;
  await accountThreads(call).push({ id: 't', title: 't', at: 2, rev: 0, messages: [said('Mail?'), reply] } as Thread);
  const doc = strFromU8(gunzipSync(Uint8Array.from(atob(sent), (c) => c.charCodeAt(0))));
  expect(doc).toContain('Here it is');
  expect(doc).not.toMatch(/SECRET|cards|gmail/);
  const back = merge([reply], [{ id: 's', from: 'agent', text: 'Here it is', at: 2, tools: 0 }], 3);
  expect(back).toHaveLength(1);
  expect(back[0]!.cards).toEqual(cards);
});
