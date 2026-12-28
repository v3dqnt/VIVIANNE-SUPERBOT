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
