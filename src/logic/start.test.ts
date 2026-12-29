import type { Machine } from './jobs';
import { fit, isCode, modelsFor, movedTo, named, optionsOf, saysOf, spotOn, takers } from './start';

const pc: Machine = {
  id: 'pc', name: 'Studio PC', cloud: false, live: true, seen_at: 0, supports: ['kind', 'mode', 'project', 'thinking'],
  seats: [
    { id: 'openai', name: 'OpenAI', kind: 'key', models: [{ id: 'big', name: 'Big', thinking: ['low', 'high'] }, { id: 'plain', name: 'Plain' }] },
    { id: 'harness', name: 'Agents', kind: 'agent', modes: ['ask'], models: [{ id: 'coder', name: 'Coder', children: [{ id: 'fast', name: 'Fast', thinking: ['medium', 'high'] }] }] },
  ],
};
const old: Machine = { ...pc, id: 'old', name: 'Old laptop', supports: ['project'] };
const cloud: Machine = { ...pc, id: 'c', name: 'Cloud', cloud: true };
const big = { seat: 'openai', model: 'big', name: 'Big' };

test('only a computer that is on and knows the parts takes it', () => {
  expect(takers([pc, old, cloud], null).able).toEqual([pc]);
  expect(takers([cloud], null).why).toMatch('No computer');
  expect(takers([{ ...pc, live: false }], 'pc').why).toBe('Studio PC is off. Open Vivianne there to start this.');
  expect(takers([pc, old], 'old').why).toBe('Update Vivianne on Old laptop to start this from here.');
  expect(takers([pc], 'gone').why).toMatch('no longer');
});

test('it offers what the computer said for that model', () => {
  expect(optionsOf([pc], big)).toEqual({ modes: ['auto', 'ask', 'plan'], thinking: ['low', 'high'] });
  expect(optionsOf([pc], { seat: 'openai', model: 'plain', name: 'Plain' }).thinking).toEqual([]);
  expect(optionsOf([pc], { seat: 'harness', model: 'coder', sub: 'fast', name: 'Coder, Fast' })).toEqual({ modes: ['ask'], thinking: ['medium', 'high'] });
  expect(modelsFor([pc], null).map((r) => r.name)).toEqual(['OpenAI', 'Coder']);
});

test('every model is listed, and what cannot take it says why', () => {
  const wild: Machine = { ...pc, seats: [{ ...pc.seats[1]!, models: [{ id: 'wild', name: 'Wild', modes: [] }] }] };
  const places = (machines: Machine[], worker: string | null) => modelsFor(machines, worker).flatMap((r) => r.models.map((m) => (m.place.at === 'nobody' ? m.place.why : m.place.name)));
  expect(places([wild], null)).toEqual([expect.stringMatching('does not ask')]);
  expect(fit([wild], { choice: { seat: 'harness', model: 'wild', name: 'Wild' }, mode: 'ask' })).toBeNull();
  expect(places([old], null)[0]).toBe('Update Vivianne on Old laptop to use it here.');
  expect(places([{ ...pc, live: false }], null)[0]).toMatch('is off');
  expect(places([{ ...pc, seats: [pc.seats[0]!] }, { ...pc, id: 'two', name: 'Two' }], 'pc').at(-1)).toBe('Not on the computer this is for.');
});

test('picks are made fit, and never into a mode that asks less', () => {
  expect(fit([pc], { choice: big, mode: 'plan', thinking: 'medium' })).toEqual({ choice: big, mode: 'plan', thinking: 'low' });
  const coder = { seat: 'harness', model: 'coder', name: 'Coder' };
  expect(fit([pc], { choice: coder, mode: 'auto' })).toEqual({ choice: coder, mode: 'ask' });
  expect(fit([pc], { choice: coder, mode: 'plan' })).toBeNull();
  expect(fit([pc], { choice: { ...big, model: 'gone' }, mode: 'ask' })).toBeNull();
  expect(fit([pc], null)).toBeNull();
  expect(saysOf('ask', { ...coder, sub: 'fast', name: 'Coder, Fast' })).toMatch('allowed in Coder on');
});

test('a model they named is the exact one or the only one that fits, else the close ones', () => {
  expect(named([pc], 'big')).toMatchObject({ choice: { seat: 'openai', model: 'big' } });
  expect(named([pc], 'coder fast')).toMatchObject({ choice: { seat: 'harness', sub: 'fast' } });
  expect(named([pc], 'gemini')).toEqual({ close: ['Big', 'Plain', 'Coder', 'Coder, Fast'] });
});

test('anything but a plain task for the Superbot section is code', () => {
  expect([{ kind: 'code' }, {}, { kind: 'chores' }, { kind: 'superbot', project: 'shop' }, { kind: 'superbot', thread: 't' }, { kind: 'superbot' }].map(isCode)).toEqual([true, true, true, true, true, false]);
});

test('one name in two places is asked about, and the place settles it', () => {
  const two: Machine = { ...pc, seats: [...pc.seats, { id: 'router', name: 'OpenRouter', kind: 'key', models: [{ id: 'openai/big', name: 'Big' }] }] };
  expect(named([two], 'big')).toEqual({ close: ['Big (OpenAI)', 'Big (OpenRouter)'] });
  expect(named([two], 'big openrouter')).toMatchObject({ choice: { seat: 'router' } });
});

test('a conversation whose computer is gone offers the ones that are on, and none while it is listed', () => {
  const off = { ...pc, id: 'off', live: false };
  expect(movedTo([pc, off, cloud], 'gone')).toEqual([pc]);
  expect(movedTo([pc, off], 'off')).toEqual([]);
  expect(movedTo([pc], null)).toEqual([]);
  expect(spotOn({ ...pc, projects: [{ id: 'p1', name: 'site' }] }, 'site')).toEqual({ project: 'p1', name: 'site', thread: null, title: null });
  expect(spotOn(pc, 'site')).toBeUndefined();
});
