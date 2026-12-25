import { memoryClient } from './memory';

test('the same words about two people are one line, told when they were said', async () => {
  const said = Date.UTC(2026, 11, 25, 11, 0);
  const wall = said - new Date(said).getTimezoneOffset() * 60_000;
  const fact = { text: 'I am taking Oriel out tonight', source: 'said', private: false, began: wall, ended: null };
  const call = (async () => ({ facts: [{ ...fact, id: 'a', about: 'you' }, { ...fact, id: 'b', about: 'Oriel' }, { ...fact, id: 'c', about: 'Oriel', text: 'Oriel is my cousin', began: null }], fact_count: 3 })) as never;
  const memory = await memoryClient({ owner: 'ada', call, disk: { read: async () => null, write: async () => {}, remove: async () => {} } as never, uuid: () => 'x' });
  const { facts, count } = await memory.known('life');
  expect(count).toBe(2);
  expect(facts.map((f) => [f.id, f.same, f.began])).toEqual([['a', ['b'], said], ['c', undefined, null]]);
});
