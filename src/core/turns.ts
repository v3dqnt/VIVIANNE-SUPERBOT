import { outside } from '../bot/prompt';
import type { FileToSend, Message, VoiceNote } from '../client/types';
import { type Card, settle } from '../logic/cards/card';
import { nameOf } from '../logic/language';
import { hearAll } from './adts';
import type { Desk } from './desk';
import { readFile } from './files';
import { type Done, FORGOT, type Hands, type Turn } from './hands';
import type { Turn as Line } from './sarvam';
import { translates, written } from './tongue';
import { asksForCode, handoffTask, heavy, LIMITS, nothingYet } from '../logic/handoff';
import { spokenEvery } from '../logic/repeat';
import { WORK as GIVE } from './apps';
import { APPS, MEMORY, PLACES, PLANS, SEARCH, TRANSLATE, WORK } from './tools';
import { array, asked, EXTRACT, reads, stamp } from './words';

const MOST_THINKING = LIMITS.rounds;
/** Said when a turn is too heavy for the phone and the rest is offered to a bigger machine. */
export const handed = (why: string) =>
  `This is more than the phone can finish in one go: ${why}. I can hand the rest to your computer or a cloud machine. Say yes on the card here, and its result comes back in this conversation.`;
/** What the model is told when the phone stops a turn early, so that its last words say how far it got. */
const STOPS_HERE = (why: string) =>
  `(The phone stops this turn here: ${why}. In two or three lines, say what you found so far and what is left. Do not say it is done. The rest is offered to their computer or a cloud machine on a card, and its result comes back here.)`;
const HISTORY = 30;
const LONGEST = 8000;
const MOST_UNREAD = 40;
/** Fewer characters than this hold no fact worth a request of their own. */
const WORTH = 24;

export type Said = { text: string; files?: FileToSend[]; voice?: VoiceNote; /** They are on a call, or sent their voice. */ aloud?: boolean };

const MOST_PICTURED = 1500;
const MOST_DONE = 30;
const MOST_IDS = 600;
/** One line, cut by how long it is inside the mark, where each `<` is written as four characters. */
function fit(text: string, most: number): string {
  let out = '';
  let used = 0;
  for (const c of text.replace(/\s+/g, ' ')) {
    used += c === '<' ? 4 : c.length;
    if (used > most) return `${out}…`;
    out += c;
  }
  return out;
}
/**
 * What cards showed, so that "the second one" means something, and what the person did on them. Names, senders and ids are
 * strangers' text, so they stay inside the mark for outside data; what was done is said outside it, by app and number only.
 * What was done on is always named, shortly if need be; the rest only for the latest cards, and only while there is room.
 */
function pictured(cards: Card[], names: boolean): string {
  const count = new Map<string, number>();
  const items = cards.flatMap((c) => c.items.map((i) => {
    const n = (count.get(c.app) ?? 0) + 1;
    count.set(c.app, n);
    return { i, at: `${c.app} item ${n}` };
  }));
  const acted = items.filter((x) => x.i.did).slice(-MOST_DONE);
  const listed = new Map(acted.map((x) => [x, `${x.at}: ${fit(x.i.title, 60)}`]));
  const did = acted.map((x) => `[On the card, they did this to ${x.at}: ${x.i.did}]`);
  const written = () => [outside('cards', [...listed.values()].join('\n')), ...did].join('\n');
  for (const x of [...acted, ...(names ? items.filter((y) => !y.i.did) : [])]) {
    const had = listed.get(x);
    // An id is whole or left out: half of one would be used as if it were right.
    const ids = JSON.stringify(x.i.ids);
    listed.set(x, `${x.at}: ${fit(x.i.title, 200)}${x.i.from ? `, ${fit(x.i.from, 120)}` : ''}${ids.replaceAll('<', '&lt;').length <= MOST_IDS ? ` ${ids}` : ''}`);
    if (written().length <= MOST_PICTURED) continue;
    if (had === undefined) listed.delete(x);
    else listed.set(x, had);
  }
  return listed.size ? written() : '';
}

/** The conversation as a model takes it: taking turns, and starting with the person. */
export function lines(messages: Message[]): Line[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  const latest = messages.findLast((m) => m.cards?.length);
  for (const m of messages.filter((x) => !x.streaming && (x.text || x.read)).slice(-HISTORY)) {
    const role = m.from === 'you' ? 'user' : 'assistant';
    const shown = m.cards ? pictured(m.cards, m === latest) : '';
    // The words are cut to leave room for the cards, never the other way round.
    const said = [m.title && `[Work on the computer: ${m.title}]`, m.text, m.read].filter(Boolean).join('\n\n').slice(0, LONGEST - (shown ? shown.length + 2 : 0));
    const content = [said, shown].filter(Boolean).join('\n\n');
    const last = out.at(-1);
    if (last?.role === role) last.content += `\n\n${content}`;
    else out.push({ role, content });
  }
  return out[0]?.role === 'assistant' ? [{ role: 'user', content: '(You wrote first.)' }, ...out] : out;
}

type Hidden = { text: string; outside: Turn['outside']; /** To be seen under the reply. */ cards?: Card[] };
type Reply = { text: string; outside: Turn['outside']; cards?: Card[]; /** The chosen language it was written in. */ tongue?: string };
/** Whose words a message in the conversation may carry. */
const from = (m: Message) => m.outside ?? (m.read !== undefined || (m.from === 'bot' && m.job) ? 1 : 0);

/** What it keeps, with the ids that stop it. */
export function keeping(desk: Desk): string {
  const { reminders, watches, questions } = desk.world();
  const all = [
    ...reminders.filter((r) => r.at > desk.deps.now()).map((r) => `- reminder ${r.id}, ${stamp(r.at)}${r.every ? `, ${spokenEvery(r.every)}` : ''}: ${r.text}`),
    ...watches.map((w) => `- eye on ${w.id}: ${w.why}`),
    ...questions.map((q) => `- waits for their answer: ${q.text}`),
  ];
  const { words } = desk.world();
  const kept = all.length ? `What you keep for them:\n${all.join('\n')}` : '';
  // Spoken words reach you as text, and a name hearing has not met comes out spelt some other way.
  const dictionary = words.length ? `Their own names and words. What they say aloud may reach you spelt otherwise: read it as these, and write these: ${words.join(', ')}` : '';
  return [kept, dictionary].filter(Boolean).join('\n\n');
}

/** Turns the person starts. They run one after another. */
export function turns(desk: Desk, hands: Hands, after: (thread: string) => void) {
  const { deps } = desk;
  const stopped = new Set<string>();
  let line: Promise<unknown> = Promise.resolve();

  function tools() {
    return [...(deps.memory() ? MEMORY : []), ...(deps.computers() ? WORK : []), ...(deps.apps() ? APPS : []), ...(deps.web() ? [SEARCH] : []), TRANSLATE, ...PLACES, ...PLANS];
  }

  /** From the request to the reply. `hidden` is a request the person does not see, such as what came of a yes. */
  async function answer(id: string, reply: string, aloud: string | undefined, files: FileToSend[], hidden?: Hidden): Promise<Reply> {
    const sarvam = deps.sarvam();
    if (!sarvam) throw new Error('Add your Sarvam key in Settings first. It is what I think with.');
    const thread = desk.thread(id);
    if (!thread) throw new Error('This conversation is gone.');
    const said = thread.messages.filter((m) => m.id !== reply);
    const mine = said.filter((m) => m.from === 'you');
    const request = hidden?.text ?? mine.at(-1)?.text ?? '';
    const history = lines(said);
    // Memory is in the account, and cards stay on the phone.
    const bare = lines(said.map((m) => ({ ...m, cards: undefined })));
    const beside = await deps.memory()?.beside({ request: request.slice(0, 2000), history: bare.slice(-8).map((l) => l.content).join('\n').slice(-6000), thread: id, begins: mine.length <= 1 });
    if (beside?.asks) {
      const asks = beside.asks;
      desk.change(id, (t) => ({ ...t, asked: [...new Set([...(t.asked ?? []), asks])].slice(-20) }));
    }
    const turn: Turn = {
      thread: id,
      heard: { lines: mine.slice(-5).map((m) => m.text).filter(Boolean), answered: thread.asked ?? [] },
      files,
      outside: Math.max(hidden?.outside ?? 0, ...said.slice(-HISTORY).map(from)) as Turn['outside'],
      aloud: !!aloud,
    };
    const system = asked('Superbot', deps.now(), [reads(!!aloud, nameOf(deps.language()), translates(deps.language())), keeping(desk), beside?.standing ?? '', beside?.recalled ?? '']);
    const talk: Line[] = [{ role: 'system', content: system }, ...history, ...(hidden ? [{ role: 'user' as const, content: hidden.text }] : [])];
    const steps: NonNullable<Message['steps']> = [];
    const cards: Card[] = [...(hidden?.cards ?? [])];
    const stats = nothingYet();
    const found: { step: string; text: string }[] = [];
    /** Why the phone stopped this turn before its last step, to hand the rest on. */
    let handing: string | null = null;
    for (let left = MOST_THINKING; ; left--) {
      if (stopped.has(reply)) return { text: 'Stopped.', outside: turn.outside };
      const last = left === 0 || !!handing;
      const thought = await sarvam.think(deps.brain(), talk, last ? [] : tools(), !!aloud);
      if (stopped.has(reply)) return { text: 'Stopped.', outside: turn.outside };
      if (!thought.calls.length || last) {
        let text = thought.text || 'I have nothing to add.';
        // Too heavy for the phone: what is left can go to a bigger machine, once they say yes.
        const why = handing ?? (left === 0 ? heavy(stats) : null);
        if (why && deps.computers()) {
          const { title, task } = handoffTask(said, request, found);
          desk.needs(GIVE, { title, task, place: 'cloud', because: why }, id, `Too much for the phone, since ${why}. Hand it on to finish: ${title}`, files);
          desk.log('Offered to hand on', `${title}: ${why}.`, 'done', id);
          text = `${text}\n\n${handed(why)}`;
        }
        const chosen = deps.language();
        const put = await written(sarvam, text, chosen);
        if (stopped.has(reply)) return { text: 'Stopped.', outside: turn.outside };
        // The cards are matched against what the model wrote, which names things as the apps do.
        return { text: put.text, outside: turn.outside, cards: settle(cards, text), ...(put.done ? { tongue: chosen } : {}) };
      }
      // What is still to be translated is not shown first.
      if (thought.text && !translates(deps.language())) desk.patch(id, reply, { text: thought.text });
      talk.push(thought.turn);
      stats.rounds += 1;
      // One after another: what a call may do depends on what the one before it read.
      for (const call of thought.calls) {
        const began = deps.now();
        const done: Done = stopped.has(reply) ? { text: 'Stopped by the person.', step: 'Stopped', failed: true } : await hands.use(turn, call.name, call.args);
        stats.longestMs = Math.max(stats.longestMs, deps.now() - began);
        stats.output += done.text.length;
        if (asksForCode(call.name, call.args)) stats.code = true;
        found.push({ step: done.step, text: done.text });
        steps.push({ text: done.step, failed: !!done.failed });
        if (done.card) cards.push(done.card);
        desk.patch(id, reply, { steps: [...steps] });
        talk.push({ role: 'tool', tool_call_id: call.id, content: done.text });
      }
      // Code to run, too much read, or a step too slow: it stops here rather than go on to its last step.
      const why = heavy(stats);
      if (why && left > 1 && deps.computers()) {
        handing = why;
        talk.push({ role: 'user', content: STOPS_HERE(why) });
      }
    }
  }

  /** What memory gets from a finished turn: a note of it, and facts drawn from what the person said. */
  async function learn(id: string, request: string, result: string, at: number) {
    const mind = deps.memory();
    if (!mind) return;
    void mind.write('life', [{ do: 'note', thread: id, asked: request, result }]).catch(() => {});
    const unread = [...desk.world().unread, request].filter(Boolean).slice(-MOST_UNREAD);
    desk.set({ unread });
    const sarvam = deps.sarvam();
    if (!sarvam || unread.join('').length < WORTH) return;
    const { text } = await sarvam.think(deps.brain(), [{ role: 'system', content: EXTRACT }, { role: 'user', content: unread.join('\n\n') }]);
    const facts = array(text);
    if (facts.length) await mind.write('life', [{ do: 'learn', facts, lines: unread }], at);
    desk.set({ unread: desk.world().unread.filter((l) => !unread.includes(l)) });
  }

  async function run(id: string, reply: string, aloud: string | undefined, files: FileToSend[], hidden?: Hidden) {
    let text: string;
    let outside: Turn['outside'] = 0;
    let cards: Card[] | undefined;
    let tongue: string | undefined;
    let failed = false;
    try {
      ({ text, outside, cards, tongue } = await answer(id, reply, aloud, files, hidden));
    } catch (error) {
      failed = true;
      text = error instanceof Error ? error.message : 'Something went wrong.';
    }
    stopped.delete(reply);
    desk.patch(id, reply, { text, failed, streaming: false, doing: undefined, ...(outside ? { outside } : {}), ...(cards?.length ? { cards } : {}), ...(!failed && (tongue || aloud) ? { aloud: tongue || deps.language() || aloud } : {}) });
    if (!failed && deps.looking() !== id) deps.notify({ title: 'Superbot', body: text, thread: id });
    await desk.save().catch(() => {});
    after(id);
    return { text, failed };
  }

  /** The words of a voice note, written into its message. */
  async function hear(id: string, mine: string, note: VoiceNote) {
    const sarvam = deps.sarvam();
    if (!sarvam) throw new Error('Add your Sarvam key in Settings first. It is what I hear with.');
    const heard = await hearAll(sarvam, await deps.sound(note));
    if (!heard.text) throw new Error('I could not hear any words in that.');
    desk.patch(id, mine, { text: heard.text });
    desk.change(id, (t) => ({ ...t, title: t.title || heard.text.slice(0, 80) }));
    return heard;
  }

  /** Hears and reads what came with a message, then answers it. */
  async function take(id: string, mine: string, reply: string, said: Said) {
    // Facts count as told now, so that a wish to forget them that comes next stands.
    const at = deps.now();
    let { text } = said;
    let aloud: string | undefined;
    try {
      const sarvam = deps.sarvam();
      if (!sarvam) throw new Error('Add your Sarvam key in Settings first. It is what I think with.');
      if (said.voice) {
        desk.patch(id, reply, { doing: 'Listening' });
        ({ text, language: aloud } = await hear(id, mine, said.voice));
      } else if (said.aloud) aloud = 'en-IN';
      if (said.files?.length) {
        desk.patch(id, reply, { doing: 'Reading your files' });
        const read = await Promise.all(said.files.map((f) => readFile(sarvam, f, text).catch((e: unknown) => `[${f.name} could not be read: ${e instanceof Error ? e.message : 'unknown'}]`)));
        desk.patch(id, mine, { read: read.join('\n\n') });
      }
    } catch (error) {
      const why = error instanceof Error ? error.message : 'Something went wrong.';
      desk.patch(id, reply, { text: why, failed: true, streaming: false, doing: undefined });
      return { text: why, failed: true };
    }
    desk.patch(id, reply, { doing: undefined });
    const result = await run(id, reply, aloud, said.files ?? []);
    // What was said up to a wish to forget is not read for facts any more, or it would come back.
    const forgot = desk.thread(id)?.messages.find((m) => m.id === reply)?.steps?.some((s) => s.text === FORGOT);
    if (forgot) desk.set({ unread: [] });
    else if (!result.failed) void learn(id, text, result.text, at).catch(() => {});
    return { ...result, language: aloud && (deps.language() || aloud) };
  }

  const queue = <T>(job: () => Promise<T>): Promise<T> => {
    const next = line.catch(() => {}).then(job);
    line = next;
    return next;
  };

  return {
    hear,
    /** Adds the message at once; the reply comes when the turns before it are done. */
    send(id: string, said: Said) {
      const at = deps.now();
      const files = said.files?.map((f, index) => ({ name: f.name, size: f.size, sha256: '', index, ...(f.path ? { path: f.path } : {}) }));
      const mine = desk.add(id, { id: deps.uuid(), from: 'you', at, text: said.text, ...(said.voice ? { voice: said.voice } : {}), ...(files?.length ? { files } : {}) });
      const reply = desk.say(id, '', { streaming: true });
      return queue(() => take(id, mine.id, reply.id, said));
    },
    /** Goes on after something happened that the person agreed to. */
    goOn(id: string, text: string, outside: Turn['outside'], aloud?: string, cards?: Card[]) {
      const reply = desk.say(id, '', { streaming: true });
      return queue(() => run(id, reply.id, aloud, [], { text, outside, ...(cards ? { cards } : {}) }));
    },
    stop: (reply: string) => void stopped.add(reply),
  };
}
export type Turns = ReturnType<typeof turns>;
