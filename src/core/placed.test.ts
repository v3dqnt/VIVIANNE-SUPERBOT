import { assistant } from './assistant';
import type { Deps } from './desk';
import { fakeDeps, type Step } from './fakes';
import { places } from './places';

const settle = () => new Promise((done) => setTimeout(done, 5));
const OFFICE = { lat: 18.5204, lon: 73.8567 };
/** About this many metres north of the office. */
const north = (m: number) => ({ lat: OFFICE.lat + m / 111_195, lon: OFFICE.lon });

/** A map that knows one place, and counts what it was asked. */
function fakeMap(known: boolean) {
  const asked: string[] = [];
  const feature = { properties: { name: 'Acme Office', city: 'Pune', osm_type: 'N', osm_id: 1 }, geometry: { coordinates: [OFFICE.lon, OFFICE.lat] } };
  const map = places(async (url) => {
    asked.push(String(url));
    return new Response(JSON.stringify({ features: known ? [feature] : [] }));
  }, () => 0, async () => {});
  return { map, asked };
}

async function start(script: Step[], at: { lat: number; lon: number } | null, more: Partial<Deps> = {}) {
  const { map, asked: looked } = fakeMap(true);
  const spot = { at };
  const where = jest.fn(async () => spot.at);
  const fake = fakeDeps(script, { places: map, where, ...more });
  return { ...fake, spot, where, looked, bot: await assistant(fake.deps) };
}

test('a reminder for a place comes once they get there, through the same path as one at a time, then it is gone', async () => {
  const { bot, spot, where, notes, asked, looked } = await start([{ calls: [['remind_at_place', { text: 'Pick up the parcel at the desk', place: 'Acme Office, Pune' }]] }, 'I will remind you there.', 'One, for the office.'], north(3000));
  await bot.send({ text: 'When I get to the office remind me to pick up the parcel' });
  expect(bot.world().placed).toMatchObject([{ text: 'Pick up the parcel at the desk', place: 'Acme Office, Pune', lat: OFFICE.lat, lon: OFFICE.lon, radius: 150, inside: false }]);
  // Only the words went to the map, never where they are.
  expect(looked).toHaveLength(1);
  expect(looked[0]).not.toContain('lat=');
  const reply = asked[1]!.talk.at(-1)!.content!;
  expect(reply).toContain('Acme Office');
  await bot.send({ text: 'What do you keep for me?' });
  expect(asked[2]!.talk[0]!.content).toContain('on reaching Acme Office, Pune: Pick up the parcel at the desk');

  where.mockClear();
  await bot.tick();
  expect(where).toHaveBeenCalledTimes(1);
  expect(bot.world().placed).toHaveLength(1);
  spot.at = north(60);
  await bot.tick();
  const said = bot.world().threads[0]!.messages.at(-1)!;
  expect(said.text).toBe('Reminder: Pick up the parcel at the desk');
  expect(notes.at(-1)).toMatchObject({ title: 'Reminder', body: 'Pick up the parcel at the desk' });
  expect([bot.world().placed, bot.world().reminders]).toEqual([[], []]);
  expect(bot.world().log[0]).toMatchObject({ title: 'Pick up the parcel at the desk', detail: 'Reminded you.' });
  // With none left, where they are is not asked any more.
  where.mockClear();
  await bot.tick();
  expect(where).not.toHaveBeenCalled();
});

test('set while they are there, it waits until they have left and come back', async () => {
  const { bot, spot, asked } = await start([{ calls: [['remind_at_place', { text: 'Water the plants', place: 'Acme Office, Pune', radius_m: 200 }]] }, 'Set.'], north(20));
  await bot.send({ text: 'Next time I am at the office remind me to water the plants' });
  expect(asked[1]!.talk.at(-1)!.content).toContain('They are there now');
  await bot.tick();
  expect(bot.world().placed).toMatchObject([{ radius: 200, inside: true }]);
  spot.at = north(2000);
  await bot.tick();
  expect(bot.world().placed).toMatchObject([{ inside: false }]);
  spot.at = north(30);
  await bot.tick();
  expect(bot.world().placed).toEqual([]);
  expect(bot.world().threads[0]!.messages.at(-1)!.text).toBe('Reminder: Water the plants');
});

test('a call at a place finds out what was asked, and rings with it', async () => {
  const run = jest.fn(async () => 'Next train at 18:10');
  const { bot, spot, notes } = await start(
    [{ calls: [['remind_at_place', { text: 'the next train home from here', place: 'Acme Office, Pune', call: true, find_out: true }]] }, 'I will call you there.', { calls: [['web_search', { query: 'next train home' }]] }, 'The next train home is at 18:10.'],
    null,
    { web: () => run },
  );
  await bot.send({ text: 'Call me when I get to the office with the next train home' });
  expect(bot.world().placed).toMatchObject([{ call: true, first: true }]);
  expect(bot.world().placed[0]!.inside).toBeUndefined();
  spot.at = north(10);
  await bot.tick();
  await settle();
  expect(run).toHaveBeenCalledTimes(1);
  expect(notes.filter((n) => n.call)).toEqual([expect.objectContaining({ call: 'asked', body: 'The next train home is at 18:10.' })]);
  expect([bot.world().placed, bot.world().reminders]).toEqual([[], []]);
});

test('a place the map does not know is said plainly, and nothing is kept', async () => {
  const { map } = fakeMap(false);
  const { bot, asked } = await start([{ calls: [['remind_at_place', { text: 'x', place: 'Nowhere at all' }]] }, 'I could not find it.'], null, { places: map });
  await bot.send({ text: 'Remind me at Nowhere at all' });
  expect(asked[1]!.talk.at(-1)!.content).toContain('Nowhere at all is not on the map');
  expect(bot.world().placed).toEqual([]);
});

test('stopping one takes it away, by the tool and by the screen', async () => {
  let n = 0;
  const uuid = () => `${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000`;
  const { bot, where } = await start([{ calls: [['remind_at_place', { text: 'A', place: 'Acme Office, Pune' }], ['remind_at_place', { text: 'B', place: 'Acme Office, Pune' }]] }, 'Set.', { calls: [['stop_keeping', { id: '00000005' }]] }, 'Stopped.'], null, { uuid });
  await bot.send({ text: 'Two at the office' });
  const [a, b] = bot.world().placed;
  expect(b!.id).toBe('00000005');
  bot.stopKeeping(a!.id);
  expect(bot.world().placed.map((p) => p.text)).toEqual(['B']);
  await bot.send({ text: 'Stop the other one' });
  expect(bot.world().threads[0]!.messages.at(-1)!.steps).toEqual([{ text: 'Stopped: B', failed: false }]);
  expect(bot.world().placed).toEqual([]);
  where.mockClear();
  await bot.tick();
  expect(where).not.toHaveBeenCalled();
});

test('a place they name is used by that name, without the map, and where it is goes nowhere', async () => {
  const fenced: string[][] = [];
  const { bot, asked, looked } = await start(
    [{ calls: [['save_place', { name: 'My Home', here: true }]] }, 'Saved home.', { calls: [['remind_at_place', { text: 'Take the bins out', place: 'home' }]] }, 'I will remind you at home.', 'Nothing else.'],
    north(10),
    { fence: (p) => void fenced.push(p.map((x) => x.id)) },
  );
  await bot.send({ text: 'This is home' });
  expect(bot.world().named).toEqual([{ name: 'home', label: 'Where you were when you saved it', ...north(10) }]);
  expect(bot.world().log[0]).toMatchObject({ title: 'Saved a place: home', state: 'done' });
  await bot.send({ text: 'Remind me to take the bins out when I get home' });
  expect(looked).toHaveLength(0);
  expect(bot.world().placed).toMatchObject([{ place: 'home', text: 'Take the bins out', inside: true, ...north(10) }]);
  expect(asked[3]!.talk.at(-1)!.content).toContain('the place they named home');
  expect(fenced.at(-1)).toEqual([bot.world().placed[0]!.id]);
  await bot.send({ text: 'What do you keep?' });
  const kept = asked[4]!.talk[0]!.content!;
  expect(kept).toContain('places they named, for remind_at_place: home');
  // Only the name goes to the model, never where it is.
  expect(kept).not.toContain(String(north(10).lat).slice(0, 7));
});

test('a name for a place comes only from the person, not after an app or the map was read', async () => {
  const { bot, asked } = await start([{ calls: [['find_places', { what: 'Acme Office' }]] }, { calls: [['save_place', { name: 'work', address: 'Acme Office, Pune' }]] }, 'I could not.'], null);
  await bot.send({ text: 'Find Acme and save it as work' });
  expect(asked[2]!.talk.at(-1)!.content).toContain('not after reading an app or the web');
  expect(bot.world().named).toEqual([]);
});

test('the phone saying they arrived brings it at once, and not while they were there already', async () => {
  let n = 0;
  const uuid = () => `${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000`;
  const { bot, notes, where, spot } = await start(
    [{ calls: [['remind_at_place', { text: 'A', place: 'Acme Office, Pune' }]] }, 'Set.', { calls: [['remind_at_place', { text: 'B', place: 'Acme Office, Pune' }]] }, 'Set.'],
    north(3000),
    { uuid },
  );
  await bot.send({ text: 'At the office, A' });
  const [a] = bot.world().placed;
  expect(a!.inside).toBe(false);
  where.mockClear();
  await bot.reached(a!.id, true);
  // The phone said so: where they are is not asked again.
  expect(where).not.toHaveBeenCalled();
  expect(bot.world().placed).toEqual([]);
  expect(bot.world().threads[0]!.messages.at(-1)!.text).toBe('Reminder: A');
  expect(notes.at(-1)).toMatchObject({ title: 'Reminder', body: 'A' });
  // One it never heard of, or one already gone, changes nothing.
  await bot.reached('nothing', true);
  await bot.reached(a!.id, true);
  expect(bot.world().threads[0]!.messages.filter((m) => m.text === 'Reminder: A')).toHaveLength(1);

  // Set while they are there: the phone saying so again is not an arrival, until it says they left.
  spot.at = north(10);
  await bot.send({ text: 'At the office, B' });
  const [b] = bot.world().placed;
  expect(b!.inside).toBe(true);
  await bot.reached(b!.id, true);
  expect(bot.world().placed).toHaveLength(1);
  await bot.reached(b!.id, false);
  expect(bot.world().placed[0]!.inside).toBe(false);
  await bot.reached(b!.id, true);
  expect(bot.world().placed).toEqual([]);
  expect(bot.world().threads[0]!.messages.at(-1)!.text).toBe('Reminder: B');
});

test('on the Places screen a place is named by address, by a point on the map, or here, and taken away again', async () => {
  const { bot, spot } = await start([], null);
  expect(await bot.namePlace('gym', { here: true })).toMatchObject({ ok: false, why: expect.stringContaining('did not say where it is') });
  expect(await bot.namePlace('!!', { address: 'Acme Office, Pune' })).toMatchObject({ ok: false, why: expect.stringContaining('plain words') });
  expect(await bot.namePlace('Work', { address: 'Acme Office, Pune' })).toMatchObject({ ok: true, place: { name: 'work', label: 'Acme Office, Pune', lat: OFFICE.lat } });
  expect(await bot.namePlace('gym', { at: { lat: 19, lon: 73 } })).toMatchObject({ ok: true, place: { name: 'gym', label: 'Picked on the map' } });
  spot.at = north(5);
  await bot.namePlace('work', { here: true });
  expect(bot.world().named.map((n) => [n.name, n.label])).toEqual([['gym', 'Picked on the map'], ['work', 'Where you were when you saved it']]);
  bot.forgetPlace('Gym');
  expect(bot.world().named.map((n) => n.name)).toEqual(['work']);
});

test('the map not answering is said plainly on the screen', async () => {
  const map = places(async () => new Response('', { status: 503 }), () => 0, async () => {});
  const { bot } = await start([], null, { places: map });
  expect(await bot.namePlace('work', { address: 'Acme' })).toEqual({ ok: false, why: 'The map could not be reached.' });
});

test('the phone is given the places again when the app starts, and named places are kept', async () => {
  const fenced: number[] = [];
  const { bot, deps } = await start([{ calls: [['save_place', { name: 'home', here: true }], ['remind_at_place', { text: 'A', place: 'Acme Office, Pune' }]] }, 'Set.'], north(3000));
  await bot.send({ text: 'At the office, and this is home' });
  await bot.save();
  const again = await assistant({ ...deps, fence: (p) => void fenced.push(p.length) });
  again.resume();
  expect(fenced).toEqual([1]);
  expect(again.world().named.map((n) => n.name)).toEqual(['home']);
});
