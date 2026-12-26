import type { FileToSend, Tell } from '../client/types';
import { type Choice, earlierOf, railOf, whoRuns } from '../logic/jobs';
import type { Desk } from './desk';
import type { Thread } from './world';

const why = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');
const MOST_WORKS = 100;

/** Work given to the person's computer or cloud machine, from the order to its result in the conversation. */
export function works(desk: Desk, ended: (id: string) => void) {
  const { deps } = desk;

  const going = new Set<string>();
  const change = (id: string, part: object) => desk.set({ works: desk.world().works.map((w) => (w.id === id ? { ...w, ...part } : w)) });

  /** Their computer when it is on: what the person chose, or a coding agent, or any model. Otherwise the cloud. */
  async function worker(): Promise<Choice> {
    const chosen = deps.worker();
    const computers = deps.computers();
    if (!computers) throw new Error('Nobody is signed in, so there is no computer to give this to. They can sign in under Settings.');
    const machines = await computers.machines().catch((error: unknown) => {
      if (chosen) return null;
      throw error;
    });
    if (chosen && (!machines || whoRuns(machines, chosen).at !== 'nobody')) return chosen;
    if (!machines!.some((m) => m.live && !m.cloud) && (await computers.cloud())) return { seat: 'sarvam', model: deps.brain(), name: 'Sarvam, in the cloud' };
    const all = railOf(machines!).flatMap((r) => r.models.map((m) => ({ ...m, agent: r.agent })));
    // Only a choice some computer still has is worth waiting for.
    if (chosen && all.some((m) => m.choice.seat === chosen.seat && m.choice.model === chosen.model)) return chosen;
    const on = all.filter((m) => m.place.at !== 'nobody');
    // Nothing that is off is picked for them.
    const found = on.find((m) => m.agent) ?? on[0];
    if (!found) throw new Error('No computer of theirs is on, and there is no cloud machine. This needs one: Vivianne open on a computer, signed in to the same account.');
    return found.choice;
  }

  async function run(id: string, go: (tell: Tell) => Promise<void>) {
    const work = desk.world().works.find((w) => w.id === id);
    if (!work || going.has(id)) return;
    going.add(id);
    let failed = false;
    try {
      await go((now) => {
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
    change(id, { state: failed ? 'failed' : 'done', at: deps.now(), seen: looking });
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

  return {
    worker,
    /** The person's next words in a conversation of a computer's: it goes on there, with the model it is on. */
    async goOn(thread: string, task: string, files: FileToSend[], there: number): Promise<void> {
      const home = desk.thread(thread)!;
      const message = desk.say(thread, '', { streaming: true, doing: 'Sending', there });
      const id = deps.uuid();
      desk.set({ works: [...desk.world().works, { id, thread, message: message.id, title: desk.thread(thread)!.title || task.slice(0, 80), at: deps.now(), state: 'running' as const, seen: false }].slice(-MOST_WORKS) });
      void run(id, (tell) => onward(id, home, task, files, tell));
    },
    /** Starts it and comes back at once; the rest happens in the conversation. `into`: it goes on in that one of a computer's. */
    async start(thread: string, title: string, task: string, files: FileToSend[], into?: Thread, call = false): Promise<string> {
      const choice = into ? null : await worker();
      const said = desk.thread(thread)?.messages ?? [];
      const before = desk.world().works.filter((w) => w.thread === thread && w.job && !w.into).at(-1);
      const message = desk.say(thread, '', { streaming: true, doing: 'Sending', title });
      const id = deps.uuid();
      desk.set({ works: [...desk.world().works, { id, thread, message: message.id, title, at: deps.now(), state: 'running' as const, seen: false, ...(into ? { into: into.id } : {}), ...(call ? { call } : {}) }].slice(-MOST_WORKS) });
      void run(id, (tell) => (into ? onward(id, into, task, files, tell) : deps.computers()!.give({ id, chat: thread, text: task, files, choice: choice!, after: before?.job, earlier: earlierOf(said.at(-1)?.text === task ? said.slice(0, -1) : said) }, tell)));
      return id;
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
      const on = machines === null ? 'Which computers are on could not be found out.' : machines.map((m) => `- ${m.name}: ${m.live ? 'on' : 'off'}${m.cloud ? ', in the cloud' : ''}`).join('\n') || 'No computer is connected.';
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
