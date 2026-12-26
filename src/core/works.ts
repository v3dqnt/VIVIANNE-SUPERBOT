import type { How } from '../client/bot';
import type { FileToSend, Tell } from '../client/types';
import { type Choice, earlierOf, type Spot, type Thinking } from '../logic/jobs';
import { doer, fit, named, optionsOf, type Picks, takers } from '../logic/start';
import { WORK } from './apps';
import type { Desk } from './desk';
import { workThread } from './finds';
import type { Sent, Thread } from './world';

const why = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');
const MOST_WORKS = 100;
/** What a computer says of work it holds until this phone is allowed there (`work/park.rs` in the desktop's repository). */
const HELD = 'Allow this phone on';

/** Work given to the person's computer or cloud machine, from the order to its result in the conversation. */
export function works(desk: Desk, ended: (id: string) => void) {
  const { deps } = desk;

  const going = new Set<string>();
  const change = (id: string, part: object) => desk.set({ works: desk.world().works.map((w) => (w.id === id ? { ...w, ...part } : w)) });

  const computers = () => {
    const found = deps.computers();
    if (!found) throw new Error('Nobody is signed in, so there is no computer to give this to. They can sign in under Settings.');
    return found;
  };

  /** What was said before this request, for the computer to find the place by their own words. */
  function earlier(thread: string, task: string): string {
    const said = (desk.thread(thread)?.messages ?? []).filter((m) => !m.streaming);
    return earlierOf(said.at(-1)?.text === task ? said.slice(0, -1) : said);
  }

  /**
   * Who does a task for the Superbot section: the model the chat answers with, or the one they named, on a computer that is
   * on, else the cloud. Never another model unsaid.
   */
  async function section(wish: { model?: string; thinking?: string; place?: string; title?: string }): Promise<{ choice: Choice; how: How }> {
    const machines = await computers().machines();
    let choice: Choice = { seat: 'sarvam', model: deps.brain(), name: 'Sarvam' };
    if (wish.model) {
      const found = named(machines, wish.model);
      if ('close' in found) throw new Error(`Which model? These are on their computers: ${found.close.join(', ') || 'none'}. Ask them, and give its name in full.`);
      choice = found.choice;
    }
    const on = machines.filter((m) => m.live && !m.cloud);
    const able = on.filter((m) => m.supports?.includes('kind'));
    const one = wish.place === 'cloud' ? undefined : able.find((m) => doer([m], choice));
    if (one) {
      const asked = wish.thinking as Thinking;
      const level = one.supports?.includes('thinking') && optionsOf([one], choice).thinking.includes(asked) ? { thinking: asked } : {};
      const titled = wish.title && one.supports?.includes('title') ? { title: wish.title } : {};
      return { choice, how: { kind: 'superbot', worker: one.id, ...level, ...titled } };
    }
    // A cloud machine is given an order as it always was, and kept to it: one that does not know `kind` would never take it.
    if (wish.place !== 'pc' && (wish.place === 'cloud' || !on.length)) {
      if (choice.seat === 'sarvam' && (await computers().cloud())) return { choice: { ...choice, name: 'Sarvam, in the cloud' }, how: { place: 'cloud' } };
      if (wish.place === 'cloud') throw new Error(choice.seat === 'sarvam' ? 'There is no cloud machine to run this on. It can run on one of their computers.' : `A cloud machine runs only Sarvam's models, not ${choice.name}.`);
    }
    const first = on[0];
    if (!first) throw new Error('No computer of theirs is on. Open Vivianne on one, signed in to the same account.');
    if (!able.length) throw new Error(`Update Vivianne on ${first.name} to start this from here.`);
    const there = [...new Set(able.flatMap((m) => m.seats.flatMap((seat) => seat.models.map((x) => x.name))))].slice(0, 8).join(', ');
    throw new Error(choice.seat === 'sarvam' ? `Add your Sarvam key in Vivianne on ${first.name}. Or name one of the models there: ${there || 'none yet'}.` : `${choice.name} is not on a computer that is on.`);
  }

  /** Coding work with exactly their picks, after looking again at what the computer can do now. Throws what to tell them. */
  async function code(wish: { thread?: string; worker?: string; spot?: Spot; title: string }, picks: Picks) {
    const into = wish.thread ? await workThread(desk, wish.thread) : undefined;
    if (wish.thread && !into) throw new Error('That conversation is not in your account any more.');
    const thread = into?.id ?? wish.spot?.thread ?? undefined;
    const find = !into && !wish.spot;
    const needs = [...(find ? ['find'] : wish.spot ? ['project'] : []), ...(thread ? ['switch_model'] : [])];
    const { able, why } = takers(await computers().machines(), into?.desktop?.worker ?? wish.worker ?? null, needs);
    if (why) throw new Error(why);
    const now = fit(able, picks);
    if (!now || now.mode !== picks.mode || now.thinking !== picks.thinking) throw new Error('What can do this has changed. Pick again.');
    const on = doer(able, now.choice)!;
    const how: How = {
      kind: 'code', worker: on.id, mode: now.mode,
      ...(now.thinking && on.supports?.includes('thinking') ? { thinking: now.thinking } : {}),
      ...(on.supports?.includes('title') ? { title: wish.title } : {}),
      ...(find ? { find: true } : {}),
      ...(wish.spot ? { project: wish.spot.project } : {}),
      ...(thread ? { switch_model: true } : {}),
    };
    return { choice: now.choice, how, picks: now, into, home: thread ? { thread, worker: on.id } : undefined };
  }

  async function run(id: string, go: (tell: Tell) => Promise<void>) {
    const work = desk.world().works.find((w) => w.id === id);
    if (!work || going.has(id)) return;
    going.add(id);
    let failed = false;
    let spots: Spot[] | undefined;
    let coding: string | undefined;
    try {
      await go((now) => {
        spots = now.spots ?? spots;
        coding = now.coding ?? coding;
        desk.patch(work.thread, work.message, now);
        if (now.failed !== undefined) failed = now.failed;
        if (now.on && now.on !== desk.world().works.find((w) => w.id === id)?.on) change(id, { on: now.on });
        if (!now.job) return;
        change(id, { job: now.job });
        // Written at once: from here on it goes on without the phone, and must be found again.
        void desk.save();
      });
    } catch (error) {
      failed = true;
      const text = desk.thread(work.thread)?.messages.find((m) => m.id === work.message)?.text;
      desk.patch(work.thread, work.message, { text: [text, why(error)].filter(Boolean).join('\n\n'), failed: true });
    }
    going.delete(id);
    desk.patch(work.thread, work.message, { streaming: false, doing: undefined });
    // Somebody signed out, or threw the conversation away.
    if (!desk.world().works.some((w) => w.id === id)) return;
    const looking = deps.looking() === work.thread;
    const sent = desk.world().works.find((w) => w.id === id)?.sent;
    // Not finished: it waits for them to say where, or how.
    if (!failed && sent && (spots || coding !== undefined)) {
      change(id, { state: 'done', at: deps.now(), seen: true, closed: true });
      if (spots) {
        desk.set({ questions: [...desk.world().questions.filter((q) => q.id !== id), { kind: 'place', id, thread: work.thread, at: deps.now(), text: sent.title, spots }] });
        if (!looking) deps.notify({ title: 'Superbot needs a yes', body: `Where does this belong: ${sent.title}`, thread: work.thread });
      } else if (!desk.world().waiting.items.some((n) => (n.args as { from?: string } | null)?.from === id)) {
        desk.needs(WORK, { title: sent.title, task: sent.task, kind: 'code', ...(work.call ? { call: true } : {}), from: id }, work.thread, `Run this on your computer: ${sent.title}`, sent.files.map(deps.file), sent.earlier);
      }
      await desk.save().catch(() => {});
      return;
    }
    change(id, { state: failed ? 'failed' : 'done', at: deps.now(), seen: looking });
    const shown = desk.thread(work.thread)?.messages.find((m) => m.id === work.message)?.text ?? '';
    // It was held for a yes on the computer and ended without one (Vivianne closed, or a day passed): nothing ran, so it
    // is offered again.
    if (failed && sent && shown.includes(HELD)) {
      const again = sent.picks ? { kind: 'code' } : { kind: 'superbot', ...(sent.model ? { model: sent.model } : {}) };
      desk.needs(WORK, { title: sent.title, task: sent.task, ...again, ...(sent.call ? { call: true } : {}) }, work.thread, `It was not started: this phone has to be allowed on your computer. Send “${sent.title}” again?`, sent.files.map(deps.file), sent.earlier);
    }
    if (work.call) deps.notify({ title: 'Finished', body: `${work.title}: ${failed ? 'it did not work.' : 'it is finished.'}`, thread: work.thread, call: 'asked' });
    else if (!looking) deps.notify({ title: failed ? 'It did not work' : 'Finished', body: work.title, thread: work.thread });
    await desk.save().catch(() => {});
    ended(id);
  }

  /** Sends the next words to a conversation of a computer's: it goes on there, with the model it is on. */
  async function onward(id: string, { id: thread, desktop }: Thread, text: string, files: FileToSend[], tell: Tell) {
    const computers = deps.computers();
    if (!computers) throw new Error('Sign in to go on with this. It is on a computer of yours.');
    const { worker: at, name, seat, model } = desktop!;
    if (!(await computers.machines()).some((m) => m.id === at && m.live)) throw new Error(`This conversation is on ${name}, which is off. Open Vivianne there and send it again.`);
    await computers.give({ id, chat: thread, text, files, choice: { seat, model, name: model }, earlier: '', home: { thread, worker: at } }, tell);
  }

  type Launch = { choice: Choice; how?: How; home?: { thread: string; worker: string }; into?: Thread; call?: boolean; earlier?: string; picks?: Picks };

  /** Starts it and comes back at once; the rest happens in the conversation. */
  function launch(thread: string, title: string, task: string, files: FileToSend[], { choice, how, home, into, call, picks, earlier: before }: Launch): string {
    const said = before ?? earlier(thread, task);
    const message = desk.say(thread, '', { streaming: true, doing: 'Sending', title });
    const id = deps.uuid();
    const sent: Sent = {
      title, task, earlier: said, files: files.flatMap(({ name, size, path }) => (path ? [{ name, size, path }] : [])),
      ...(picks ? { picks } : {}), ...(how?.worker ? { worker: how.worker } : {}), ...(call ? { call } : {}),
      // A model they named for a task, so that sending it again asks for the same one.
      ...(!picks && how?.worker && choice.model !== deps.brain() ? { model: choice.name } : {}),
    };
    desk.set({ works: [...desk.world().works, { id, thread, message: message.id, title, at: deps.now(), state: 'running' as const, seen: false, sent, ...(into ? { into: into.id } : {}), ...(call ? { call } : {}) }].slice(-MOST_WORKS) });
    void run(id, (tell) => computers().give({ id, chat: home?.thread ?? thread, text: task, files, choice, earlier: said, ...(how ? { how } : {}), ...(home ? { home } : {}) }, tell));
    return id;
  }

  return {
    earlier,
    section,
    code,
    launch,
    /** The person's next words in a conversation of a computer's: it goes on there, with the model it is on. */
    async goOn(thread: string, task: string, files: FileToSend[], there: number): Promise<void> {
      const home = desk.thread(thread)!;
      const message = desk.say(thread, '', { streaming: true, doing: 'Sending', there });
      const id = deps.uuid();
      desk.set({ works: [...desk.world().works, { id, thread, message: message.id, title: desk.thread(thread)!.title || task.slice(0, 80), at: deps.now(), state: 'running' as const, seen: false }].slice(-MOST_WORKS) });
      void run(id, (tell) => onward(id, home, task, files, tell));
    },
    /** They picked where it belongs: the same work, with the same picks, goes there. */
    async place(question: string, spot: Spot): Promise<void> {
      const open = () => desk.world().questions.find((q) => q.id === question && q.kind === 'place');
      const asked = open();
      const sent = desk.world().works.find((w) => w.id === question)?.sent;
      if (!asked || !sent?.picks) throw new Error('That question is no longer open.');
      const ready = await code({ worker: sent.worker, spot, title: sent.title }, sent.picks);
      // A second tap finds nothing.
      if (!open()) throw new Error('That question is no longer open.');
      desk.set({ questions: desk.world().questions.filter((q) => q.id !== question) });
      launch(asked.thread, sent.title, sent.task, sent.files.map(deps.file), { ...ready, earlier: sent.earlier, ...(sent.call ? { call: true } : {}) });
      await desk.save();
    },
    /** After a restart: what was going on is followed again. */
    resume() {
      const computers = deps.computers();
      if (!computers) return;
      for (const work of desk.world().works) if (work.state === 'running' && work.job) void run(work.id, (tell) => computers.follow(work.job!, tell));
    },
    async status(): Promise<string> {
      const lately = desk.world().works.slice(-8).map((w) => `- ${w.title}: ${w.state}`);
      const computers = deps.computers();
      const machines = computers ? await computers.machines().catch(() => null) : [];
      const models = (m: NonNullable<typeof machines>[number]) => m.seats.flatMap((seat) => seat.models.map((x) => `${x.name}${x.thinking?.length ? ` (thinking: ${x.thinking.join(', ')})` : ''}`)).join('; ');
      const on = machines === null ? 'Which computers are on could not be found out.' : machines.map((m) => `- ${m.name}: ${m.live ? 'on' : 'off'}${m.cloud ? ', in the cloud' : ''}${m.live && !m.cloud && m.seats.length ? `. Models: ${models(m)}` : ''}${m.live && m.projects?.length ? `. Projects: ${m.projects.map((p) => p.name).join(', ')}` : ''}`).join('\n') || 'No computer is connected.';
      return `Work:\n${lately.join('\n') || 'none'}\nComputers:\n${on}`;
    },
    /** The person went on, or said that nothing more is needed. */
    close(thread: string) {
      if (desk.world().works.some((w) => w.thread === thread && !w.closed && w.state !== 'running')) {
        desk.set({ works: desk.world().works.map((w) => (w.thread === thread && w.state !== 'running' ? { ...w, seen: true, closed: true } : w)) });
      }
    },
    seen(thread: string) {
      if (desk.world().works.some((w) => w.thread === thread && !w.seen && w.state !== 'running')) {
        desk.set({ works: desk.world().works.map((w) => (w.thread === thread && w.state !== 'running' ? { ...w, seen: true } : w)) });
      }
    },
  };
}
export type Works = ReturnType<typeof works>;
