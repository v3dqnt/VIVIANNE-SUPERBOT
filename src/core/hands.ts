import { outside } from '../bot/prompt';
import type { Json } from '../bot/rust';
import { SOONEST_MINUTES } from '../bot/watch';
import type { FileToSend, Outside } from '../client/types';
import type { Card } from '../logic/cards/card';
import { blind, letterCard, replaces, tells } from '../logic/cards/drafts';
import { toCard } from '../logic/cards/kinds';
import { lean } from '../logic/cards/lean';
import { appName } from '../logic/cards/names';
import { codeOf, nameOf } from '../logic/language';
import { isEvery, spokenEvery } from '../logic/repeat';
import { inside, placeName, radiusOf } from '../logic/geofence';
import type { Maps } from './maps';
import { grave, isSlug, leads, outward, reads, ruled, spoken, WORK } from './apps';
import type { Desk } from './desk';
import { findWork, workThread } from './finds';
import type { Heard } from './memory';
import type { By } from './places';
import type { Works } from './works';
import type { NamedPlace } from './world';

/** One turn, as its tools see it. */
export type Turn = {
  thread: string;
  /** What the person said lately, which is what makes a fact theirs. */
  heard: Heard;
  files: FileToSend[];
  /**
   * Whose words may be steering what is asked for now: 0, only the person's; 1, their files' or a computer's as well,
   * which the computer has anyway; 2, an app's.
   */
  outside: 0 | Outside;
  /** They listen, and may not be looking. */
  aloud?: boolean;
};
export type Done = { text: string; /** What the person sees it did. */ step: string; failed?: boolean; card?: Card };

/** The step of a turn in which something was forgotten. */
export const FORGOT = 'Forgot something';
/** Goes with what is also shown, so that it is not said twice. */
const SEEN = '\n(They see this as a card under your reply. Say what matters in a line or two, by name, and do not list it again.)';
const MOST_WATCHES = 20;
/** Places with a name of theirs, such as home and work. */
const MOST_NAMED = 20;
/** How many of their own words are kept, and how long one may be. */
const MOST_WORDS = 100;
const MOST_WORD_LENGTH = 40;
/** Letters, digits, and the marks inside a name: nothing that could read as an instruction of its own. */
const WORD = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .'’-]*$/u;
const NO_APPS = 'No apps are connected: the person has to sign in under Settings first.';
const NO_WEB = 'Searching the web goes through the account, and nobody is signed in. They can sign in under Settings.';
const NO_MEMORY = 'Memory is in the account, and nobody is signed in. They can sign in under Settings.';
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const fields = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** Where a named place is: here, a point picked on the map, or an address. */
export type Naming = { here: true } | { at: { lat: number; lon: number } } | { address: string };

/** What the tools do in a turn the person started. */
export function hands(desk: Desk, works: Works, maps: Maps) {
  const { deps } = desk;

  /** Kept sorted, so that a check may use it and a run unasked knows which only read. */
  function met(slug: string, onlyReads: boolean) {
    const tool = ruled(slug);
    const { read, act } = desk.world().tools;
    if ((onlyReads ? read : act).includes(tool)) return;
    desk.set({ tools: onlyReads ? { read: [...read, tool], act: act.filter((t) => t !== tool) } : { read: read.filter((t) => t !== tool), act: [...act, tool] } });
  }

  async function runApp(turn: Turn, slug: string, given: Record<string, unknown>): Promise<Done> {
    const apps = deps.apps();
    if (!apps) return { text: NO_APPS, step: 'Apps are not set up', failed: true };
    if (blind(slug)) return { text: 'Not sent: by its number alone, they could not see what is in it. Use the tool that sends a new one, with all of its text and who it goes to. They see it before it goes.', step: `${spoken(slug)} was not used`, failed: true };
    const args = lean(slug, given);
    const letter = tells(slug);
    const wait = (): Done => {
      if (letter) {
        // Written again, it takes the place of the one before it.
        const old = desk.world().waiting.items.filter((n) => n.thread === turn.thread && n.tool === ruled(slug) && replaces(slug, args, fields(n.args)));
        for (const n of old) desk.approved(n.id);
        desk.needs(ruled(slug), args as Json, turn.thread, '');
        return { text: `Not sent yet: they see it on a card here, with Send, Revise and Cancel. Say in one short line that it is ready${turn.aloud ? ', who it is for and what it says in short' : ', and do not repeat it'}.`, step: `${spoken(slug)} is ready for you to send` };
      }
      desk.needs(ruled(slug), args as Json, turn.thread, `It wants to do this in ${spoken(slug).split(':')[0]}.`);
      return { text: 'Not done yet: this one waits for the person to say yes, on a card right here in the conversation. Tell them so, and what it is.', step: `${spoken(slug)} waits for your yes` };
    };
    let only = reads(slug) && !desk.world().tools.act.includes(ruled(slug));
    if (!only && (letter || grave(slug) || !deps.auto() || (turn.outside && outward(slug, args)))) return wait();
    if (only && turn.outside && leads(args)) return wait();
    let ran = await apps.run(only ? 'look' : 'act', slug, args);
    if (!ran.ok && ran.refused && only) {
      // Its name says it reads and Composio says it does not.
      only = false;
      met(slug, false);
      if (!deps.auto() || (turn.outside && outward(slug, args))) return wait();
      ran = await apps.run('act', slug, args);
    }
    if (!ran.ok && ran.refused) return wait();
    if (ran.ok) met(slug, only);
    turn.outside = 2;
    const card = ran.ok ? (letterCard(slug, args, deps.now()) ?? toCard(slug, args, ran.text)) : null;
    return { text: outside(slug, ran.text) + (card && !turn.aloud ? SEEN : ''), step: spoken(slug), failed: !ran.ok, ...(card ? { card } : {}) };
  }

  async function memory(turn: Turn, name: 'remember' | 'recall' | 'answer' | 'forget', args: Record<string, unknown>): Promise<Done> {
    const mind = deps.memory();
    const step = { remember: 'Remembered something', recall: 'Looked in memory', answer: 'Settled a question', forget: FORGOT }[name];
    if (!mind) return { text: NO_MEMORY, step: 'No memory while signed out', failed: true };
    if (name === 'recall') {
      const { text: found = '', failed } = await mind.recall(args);
      return { text: found, step, failed };
    }
    const deed = name === 'forget' ? { do: name, args } : { do: name, args, heard: turn.heard };
    const replies = await mind.write('life', [deed]);
    if (!replies) return { text: 'Kept on the phone. It goes into memory when the service can be reached.', step };
    const said = replies[0];
    if (said?.asks) {
      const id = said.asks;
      desk.change(turn.thread, (t) => ({ ...t, asked: [...new Set([...(t.asked ?? []), id])].slice(-20) }));
    }
    return { text: said?.text ?? 'Done.', step, failed: said?.failed };
  }

  function remind(turn: Turn, args: Record<string, unknown>): Done {
    const after = Number(args.in_minutes);
    const at = after > 0 ? deps.now() + Math.round(after * 60_000) : Date.parse(text(args.at));
    const what = text(args.text);
    if (!what || Number.isNaN(at)) return { text: 'Error: it needs text, and in_minutes or at as YYYY-MM-DDTHH:MM.', step: 'A reminder', failed: true };
    if (at <= deps.now()) return { text: 'Error: that time is over.', step: 'A reminder', failed: true };
    const id = deps.uuid().slice(0, 8);
    const every = isEvery(args.every) ? args.every : undefined;
    desk.set({ reminders: [...desk.world().reminders, { id, thread: turn.thread, at, text: what, ...(args.call === true ? { call: true } : {}), ...(args.find_out === true ? { first: true } : {}), ...(every ? { every } : {}) }].sort((a, b) => a.at - b.at) });
    deps.schedule(desk.world().reminders);
    const often = spokenEvery(every);
    return { text: `Set (id ${id})${often ? `, ${often} at the same time` : ''}.`, step: `Reminder: ${what}${often ? `, ${often}` : ''}` };
  }

  const namedAs = (said: string) => desk.world().named.find((n) => n.name === placeName(said));

  /** Found on the map now, or among the places they named, so that only where they are has to be known later, and that never leaves the phone. */
  async function remindAtPlace(turn: Turn, args: Record<string, unknown>): Promise<Done> {
    const [what, place] = [text(args.text), text(args.place)];
    const step = `Reminder at ${place || 'a place'}`;
    if (!what || !place) return { text: 'Error: it needs text and a place.', step, failed: true };
    const own = namedAs(place);
    // Only the words go to the map. Where they are stays on the phone, to know if they are there already.
    const found = own ?? (await deps.places.one(place));
    if (!found || typeof found.lat !== 'number' || typeof found.lon !== 'number') {
      const names = desk.world().named.map((n) => n.name).join(', ');
      return { text: `Error: ${place} is not on the map. Ask for the place with its town, or its address.${names ? ` Their named places are: ${names}.` : ''} For their home or work, they can save it once with save_place, by its address or while they are there.`, step, failed: true };
    }
    const id = deps.uuid().slice(0, 8);
    const radius = radiusOf(args.radius_m);
    const here = await deps.where().catch(() => null);
    const there = !!here && inside({ lat: found.lat, lon: found.lon, radius }, here);
    // What they called it is kept, not the map's words, since it goes beside later turns.
    desk.set({ placed: [...desk.world().placed, { id, thread: turn.thread, text: what, place: own ? own.name : place.slice(0, 120), lat: found.lat, lon: found.lon, radius, ...(args.call === true ? { call: true } : {}), ...(args.find_out === true ? { first: true } : {}), ...(here ? { inside: there } : {}) }] });
    const note = there ? ' They are there now, so it comes the next time they arrive.' : here ? '' : ' Where they are is not known yet: the phone was not allowed to say, or could not find out. It comes once it can tell.';
    const later = ' They see it, and can stop it, under Settings, Places.';
    if (own) return { text: `Set (id ${id}), for within ${radius} m of the place they named ${own.name}.${note}${later}`, step: `Reminder at ${own.name}: ${what}` };
    turn.outside = 2;
    const named = 'title' in found ? [found.title, found.place].filter(Boolean).join(', ') : place;
    return { text: `Set (id ${id}), for within ${radius} m of ${outside('the map', named)}.${note}${later} Say which place it took, so they can tell if it is the wrong one.`, step: `Reminder at ${place}: ${what}` };
  }

  /** A name of theirs for a place: where the phone is now, a point they picked on the map, or an address the map knows. */
  async function namePlace(said: string, where: Naming): Promise<{ ok: true; place: NamedPlace } | { ok: false; why: string }> {
    const name = placeName(said);
    if (!name || !WORD.test(name)) return { ok: false, why: 'A name of one or two plain words, such as home or work.' };
    const others = desk.world().named.filter((n) => n.name !== name);
    if (others.length >= MOST_NAMED) return { ok: false, why: `There are ${MOST_NAMED} named places already. Take one away first.` };
    let place: NamedPlace;
    if ('here' in where) {
      const at = await deps.where().catch(() => null);
      if (!at) return { ok: false, why: 'The phone did not say where it is. Location may be off for Superbot in the phone\'s settings. Or give the address instead.' };
      place = { name, label: 'Where you were when you saved it', ...at };
    } else if ('at' in where) {
      if (!Number.isFinite(where.at.lat) || !Number.isFinite(where.at.lon)) return { ok: false, why: 'Pick a point on the map first.' };
      place = { name, label: 'Picked on the map', lat: where.at.lat, lon: where.at.lon };
    } else {
      const found = where.address ? await deps.places.one(where.address) : null;
      if (!found || typeof found.lat !== 'number' || typeof found.lon !== 'number') return { ok: false, why: `${where.address || 'That'} is not on the map. Try it with its town, or save it while you are there.` };
      place = { name, label: [found.title, found.place].filter(Boolean).join(', ').slice(0, 160) || where.address, lat: found.lat, lon: found.lon };
    }
    desk.set({ named: [...others, place].sort((a, b) => a.name.localeCompare(b.name)) });
    desk.log(`Saved a place: ${name}`, place.label, 'done');
    return { ok: true, place };
  }

  function forgetPlace(said: string): boolean {
    const { named } = desk.world();
    const name = placeName(said);
    if (!named.some((n) => n.name === name)) return false;
    desk.set({ named: named.filter((n) => n.name !== name) });
    return true;
  }

  async function watch(turn: Turn, args: Record<string, unknown>): Promise<Done> {
    const slug = args.tool;
    const why = text(args.why);
    const step = `Keeping an eye on: ${why}`;
    if (turn.outside && leads(args.args)) return { text: 'Error: this one names a web address, and text from outside was read. Ask the person to ask for it in a new conversation.', step, failed: true };
    if (!isSlug(slug) || !reads(slug) || desk.world().tools.act.includes(ruled(slug))) return { text: 'Error: only a tool that reads can be watched.', step, failed: true };
    if (desk.world().watches.length >= MOST_WATCHES) return { text: `Error: at most ${MOST_WATCHES} things at once. Stop one first.`, step, failed: true };
    const apps = deps.apps();
    if (!apps) return { text: NO_APPS, step, failed: true };
    const input = fields(args.args);
    const first = await apps.run('look', slug, input);
    if (!first.ok) return { text: outside(slug, first.text), step, failed: true };
    met(slug, true);
    const id = deps.uuid().slice(0, 8);
    const check = { id, why, thread: turn.thread, tool: ruled(slug), args: input as Json, every_minutes: Math.max(SOONEST_MINUTES, Math.round(Number(args.every_minutes)) || 15) };
    desk.set({ watches: [...desk.world().watches, check] });
    desk.limits((ledger) => ledger.saw(check, first.text, deps.now()));
    return { text: `Watching (id ${id}), every ${check.every_minutes} minutes while the app is open, and about every 15 to 30 when it is closed.`, step };
  }

  /** Their dictionary: kept as written, once each whatever the case, newest last. */
  function learn(args: Record<string, unknown>): Done {
    const given = (Array.isArray(args.words) ? args.words : [args.words]).map(text).filter((w) => w.length <= MOST_WORD_LENGTH && WORD.test(w));
    if (!given.length) return { text: 'Error: it needs the words.', step: 'Words', failed: true };
    const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();
    const kept = desk.world().words.filter((w) => !given.some(same(w)));
    if (args.forget === true) {
      desk.set({ words: kept });
      return { text: 'Taken out.', step: `Forgot the words: ${given.join(', ')}` };
    }
    const words = [...kept, ...given.filter((w, i) => given.findIndex(same(w)) === i)].slice(-MOST_WORDS);
    desk.set({ words });
    return { text: 'Kept. You read what they say with these in mind from now on.', step: `Learned: ${given.join(', ')}` };
  }

  function stop(id: string): Done {
    const { reminders, watches, placed } = desk.world();
    const found = [...reminders.map((r) => ({ id: r.id, what: r.text })), ...placed.map((p) => ({ id: p.id, what: p.text })), ...watches.map((w) => ({ id: w.id, what: w.why }))].find((x) => x.id === id);
    if (!found) return { text: 'Error: nothing has that id.', step: 'Stop', failed: true };
    desk.set({ reminders: reminders.filter((r) => r.id !== id), placed: placed.filter((p) => p.id !== id), watches: watches.filter((w) => w.id !== id) });
    deps.schedule(desk.world().reminders);
    return { text: 'Stopped.', step: `Stopped: ${found.what}` };
  }

  async function connect(turn: Turn, app: string): Promise<Done> {
    const apps = deps.apps();
    if (!apps) return { text: NO_APPS, step: 'Apps are not set up', failed: true };
    const url = await apps.link(app);
    const { questions } = desk.world();
    const id = deps.uuid();
    desk.set({ questions: [...questions.filter((q) => q.kind !== 'connect' || q.app !== app), { kind: 'connect', id, thread: turn.thread, at: deps.now(), text: `Connect ${appName(app)}`, app, url }] });
    return { text: 'A Connect button is right here in the conversation. Tell them to press it; go on once it is connected.', step: `Connect ${appName(app)}` };
  }

  /** Does one call. What goes wrong is told to the model, which can try another way. */
  async function use(turn: Turn, name: string, args: Record<string, unknown> | null): Promise<Done> {
    if (!args) return { text: 'Error: the inputs were not readable JSON.', step: name, failed: true };
    if (desk.closed()) return { text: 'Error: the person signed out.', step: name, failed: true };
    try {
      switch (name) {
        case 'remember':
        case 'recall':
        case 'answer':
        case 'forget':
          return await memory(turn, name, args);
        case 'start_work': {
          const [title, task] = [text(args.title) || 'Work', text(args.task)];
          if (!task) return { text: 'Error: it needs a task.', step: title, failed: true };
          const id = text(args.thread);
          const into = id ? await workThread(desk, id) : undefined;
          if (id && !into) return { text: 'Error: no conversation on their computers has that id. find_work gives them.', step: title, failed: true };
          const where = into ? `your computer, in ${into.title || 'an earlier conversation'}` : 'your computer';
          if (!deps.auto() || turn.outside === 2) {
            desk.needs(WORK, { title, task, ...(id ? { thread: id } : {}) }, turn.thread, `Give this to ${where}: ${title}`, turn.files);
            return { text: 'Not started yet: it waits for the person to say yes, on a card right here in the conversation. Tell them so.', step: `${title} waits for your yes` };
          }
          await works.start(turn.thread, title, task, turn.files, into, args.call === true);
          return { text: 'Started. It goes on by itself, and they see it here and how it ends.', step: `Gave to ${where}: ${title}` };
        }
        case 'find_work': {
          const found = await findWork(desk, text(args.words));
          if (turn.outside === 0) turn.outside = 1;
          return { text: found ? outside('their computers', found) : 'None. Only conversations a computer has sent to the account are found.', step: 'Looked through your projects' };
        }
        case 'work_status':
          return { text: await works.status(), step: 'Looked at the work' };
        case 'web_search': {
          const [web, query] = [deps.web(), text(args.query)];
          if (!web) return { text: NO_WEB, step: 'The web needs an account', failed: true };
          if (!query) return { text: 'Error: it needs something to look for.', step: 'A search', failed: true };
          const found = await web(query, args.news === true);
          turn.outside = 2;
          return { text: outside('the web', found), step: `Searched the web: ${query}` };
        }
        case 'translate': {
          const [words, to, from] = [text(args.text), codeOf(text(args.to)), codeOf(text(args.from))];
          const step = `Translation into ${nameOf(to) || text(args.to) || 'another language'}`;
          if (!words) return { text: 'Error: it needs the text to translate.', step, failed: true };
          if (!to) return { text: `Error: ${text(args.to) || 'that'} is not a language the translator knows. It knows English and the 22 scheduled languages of India.`, step, failed: true };
          const sarvam = deps.sarvam();
          if (!sarvam) return { text: 'Error: there is no Sarvam key. They can add one under Settings.', step, failed: true };
          const done = await sarvam.translate(words, to, from || undefined);
          return { text: `The translation, from Sarvam's translator. Give it to them as it is:\n${done}`, step };
        }
        case 'find_places':
        case 'directions': {
          const by = ['walk', 'cycle'].includes(text(args.by)) ? (text(args.by) as By) : 'drive';
          const found = name === 'find_places' ? await maps.find(text(args.what), text(args.near)) : await maps.way(text(args.from), text(args.to), by);
          const step = name === 'find_places' ? `Looked on the map: ${text(args.what)}` : `Looked for the way to ${text(args.to)}`;
          if (found.failed) return { text: found.text, step, failed: true };
          turn.outside = 2;
          return { text: outside('the map', found.text) + (found.card && !turn.aloud ? SEEN : ''), step, ...(found.card ? { card: found.card } : {}) };
        }
        case 'find_app_tools': {
          const apps = deps.apps();
          if (!apps) return { text: NO_APPS, step: 'Apps are not set up', failed: true };
          return { text: await apps.find(text(args.need)), step: `Looked for a way to: ${text(args.need)}` };
        }
        case 'use_app':
          if (!isSlug(args.tool)) return { text: 'Error: that is not a tool find_app_tools gave.', step: 'An app', failed: true };
          return await runApp(turn, args.tool, fields(args.args));
        case 'connect_app':
          return await connect(turn, text(args.app).toLowerCase());
        case 'watch':
          return await watch(turn, args);
        case 'remind':
          return remind(turn, args);
        case 'remind_at_place':
          return await remindAtPlace(turn, args);
        case 'save_place': {
          const said = text(args.name);
          if (args.forget === true) return forgetPlace(said) ? { text: 'Taken away. Reminders already set there stay.', step: `Forgot the place ${placeName(said)}` } : { text: 'Error: no place has that name.', step: 'A place', failed: true };
          // A name goes beside every turn, so only the person's own words may give one, never an app's or a page's.
          if (turn.outside === 2) return { text: 'Error: not after reading an app or the web. Ask them to say it themselves.', step: 'A place', failed: true };
          const address = text(args.address);
          if (args.here !== true && !address) return { text: 'Error: it needs here, or an address.', step: 'A place', failed: true };
          const done = await namePlace(said, args.here === true ? { here: true } : { address });
          if (!done.ok) return { text: `Error: ${done.why}`, step: `Saving ${said || 'a place'}`, failed: true };
          if (args.here === true) return { text: `Saved ${done.place.name}, where the phone is now. It is used by that name from now on.`, step: `Saved a place: ${done.place.name}` };
          turn.outside = 2;
          return { text: `Saved ${done.place.name} as ${outside('the map', done.place.label)}. Say which place it took.`, step: `Saved a place: ${done.place.name}` };
        }
        case 'learn_words':
          // They go beside every turn, so only the person's own words may add to them, never an app's or a page's.
          if (turn.outside === 2 && args.forget !== true) return { text: 'Error: not after reading an app or the web. Ask them to say the words themselves.', step: 'Words', failed: true };
          return learn(args);
        case 'stop_keeping':
          return stop(text(args.id));
        case 'ask_person': {
          const question = text(args.question);
          if (!question) return { text: 'Error: it needs a question.', step: 'A question', failed: true };
          const { id } = desk.say(turn.thread, question);
          desk.set({ questions: [...desk.world().questions, { kind: 'asked', id, thread: turn.thread, at: deps.now(), text: question }] });
          return { text: 'They see it here, and answer here.', step: 'Left you a question' };
        }
        default:
          return { text: `Error: there is no tool called ${name}.`, step: name, failed: true };
      }
    } catch (error) {
      return { text: `Error: ${error instanceof Error ? error.message : 'it did not work'}`, step: name.replaceAll('_', ' '), failed: true };
    }
  }

  return { use, runApp, met, namePlace, forgetPlace };
}
export type Hands = ReturnType<typeof hands>;
