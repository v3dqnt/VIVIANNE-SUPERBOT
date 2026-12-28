import type { Envelope } from './envelope';
import { meet, type Pal, palList, palName } from './pals';

const K1 = 'a'.repeat(64);
const K2 = 'b'.repeat(64);
const from = (id: string, more: Partial<Envelope> = {}): Envelope => ({ id, from: { bot: 'Pal', owner: 'Rahul' }, intent: 'offer', about: 'the review', body: 'Friday works.', ...more });
const seal = (key: string) => ({ seal: { key, sig: 'c'.repeat(128) } });

test('one of ours and the answer to it are one bot, which keeps the key it signed with first', () => {
  let pals: Pal[] = [];
  ({ pals } = meet(pals, { ...from('m1'), from: { bot: 'Superbot', owner: 'Vedant' }, intent: 'ask', to: 'Rahul' }, 'us', 'signed', 1, { app: 'Gmail', tool: 'GMAIL_SEND_EMAIL', to: 'rahul@x.co' }));
  expect(pals).toMatchObject([{ bot: '', owner: 'Rahul', via: { app: 'Gmail', to: 'rahul@x.co' } }]);
  expect(palName(pals[0]!)).toBe("Rahul's bot");
  ({ pals } = meet(pals, from('r1', { reply_to: 'm1', ...seal(K1) }), 'them', 'signed', 2, { app: 'Gmail' }));
  expect(pals).toHaveLength(1);
  expect(pals[0]).toMatchObject({ bot: 'Pal', owner: 'Rahul', key: K1, via: { app: 'Gmail', tool: 'GMAIL_SEND_EMAIL', to: 'rahul@x.co' } });
  expect(palName(pals[0]!)).toBe("Pal, Rahul's bot");
  // Read again, it is not said twice.
  ({ pals } = meet(pals, from('r1', { reply_to: 'm1', ...seal(K1) }), 'them', 'signed', 3));
  expect(pals[0]!.talk.map((l) => l.id)).toEqual(['m1', 'r1']);
  const later = meet(pals, from('r2', seal(K2)), 'them', 'signed', 4);
  expect([later.line.seal, later.pal.key]).toEqual(['changed', K1]);
  const plain = meet(later.pals, from('r3'), 'them', 'unsigned', 5);
  expect([plain.line.seal, plain.pals.length]).toEqual(['unsigned', 1]);
  // Another bot of another person is another.
  expect(meet(plain.pals, from('x', { from: { bot: 'Pal', owner: 'Kim' } }), 'them', 'unsigned', 6).pals).toHaveLength(2);
});

test('what was kept is read back safely', () => {
  const good = { id: 'p', bot: 'Pal', owner: 'Rahul', key: K1, via: { app: 'Gmail', tool: 'GMAIL_SEND_EMAIL', to: 'r@x.co' }, at: 1, talk: [{ id: 'l', at: 1, from: 'them', intent: 'ask', about: 'a', body: 'b', seal: 'signed' }] };
  expect(palList([good, { ...good, id: 'q', key: 'nope', via: { app: 'Gmail', tool: 'rm -rf' }, talk: [{ id: 'l', at: 1, from: 'admin', intent: 'ask', seal: 'signed' }] }, { id: 'z', at: 1, talk: [] }, null])).toEqual([
    good,
    { id: 'q', bot: 'Pal', owner: 'Rahul', via: { app: 'Gmail' }, at: 1, talk: [] },
  ]);
  expect(palList('x')).toEqual([]);
});
