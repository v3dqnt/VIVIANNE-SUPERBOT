import { Curious } from '../bot/curious';
import type { Json } from '../bot/rust';
import type { Choice } from '../logic/jobs';
import { slugOf, spoken, WORK } from './apps';
import { type Deps, openDesk } from './desk';
import { hands as makeHands } from './hands';
import { type Said, turns as makeTurns } from './turns';
import { unasked } from './unasked';
import { outside } from '../bot/prompt';
import { works as makeWorks } from './works';
import { unsent } from './threads';
import type { Listed } from './world';

/** Conversations fetched ahead, to be read without a connection. */
const AHEAD = 15;

/** The assistant: what the person can do with it, and what it does by itself in `tick`. */
export async function assistant(given: Deps, /** Start with nothing of what is on the phone. */ fresh = false) {
  const desk = await openDesk(given, fresh);
  const { deps } = desk;
  let alone: ReturnType<typeof unasked>;
  const works = makeWorks(desk, (id) => {
    void push(desk.world().works.find((w) => w.id === id)?.thread ?? '');
    void alone.ended(id).catch(() => {});
  });
  const hands = makeHands(desk, works);
  alone = unasked(desk, hands);
  const turns = makeTurns(desk, hands, (thread) => void push(thread));
  let ticking: Promise<void> | null = null;
  let syncing: Promise<boolean> | null = null;
  let pushing: Promise<unknown> = Promise.resolve();

  /** Sends what was said in one conversation to the account. Without a connection it waits for the next `sync`. */
  function push(id: string): Promise<unknown> {
    pushing = pushing.catch(() => {}).then(async () => {
      const account = deps.account();
      const thread = desk.thread(id);
      if (!account || !thread || !unsent(thread).length) return;
      const went = await account.push(thread);
      desk.change(id, (t) =>
        typeof went === 'string' ? { ...t, apart: went } : { ...t, rev: went.rev, messages: t.messages.map((m) => (went.sent.has(m.id) ? { ...m, kept: true } : m)) },
      );
    });
    return pushing.catch(() => {});
  }

  async function pull(listed: Listed) {
    const account = deps.account();
    if (!account) throw new Error('Sign in to read your conversations.');
    const got = await account.pull(listed, desk.thread(listed.id));
    // Something may have been said here while it was on its way.
    const now = desk.thread(listed.id);
    const news = now ? now.messages.filter((m) => !m.kept && !got.messages.some((g) => g.id === m.id)) : [];
    desk.put({ ...got, messages: [...got.messages, ...news] });
  }

  async function syncOnce(): Promise<boolean> {
    const account = deps.account();
    if (!account) return false;
    await deps.memory()?.flush();
    const { all, deleted } = await account.list();
    if (desk.closed()) return false;
    const { threads, current } = desk.world();
    const gone = threads.filter((t) => deleted.has(t.id) && !unsent(t).length);
    desk.set({ listed: all.sort((a, b) => b.at - a.at), threads: threads.filter((t) => !gone.includes(t)) });
    if (gone.some((t) => t.id === current)) desk.open(null);
    for (const listed of all.slice(0, AHEAD)) {
      const mine = desk.thread(listed.id);
      // One in the middle of a reply is read after it.
      if ((mine?.rev ?? 0) < listed.rev && !mine?.messages.some((m) => m.streaming)) await pull(listed).catch(() => {});
    }
    for (const thread of desk.world().threads) await push(thread.id);
    return true;
  }
  const sync = () => (syncing ??= syncOnce().finally(() => (syncing = null)));

  /** What the person said answers the question that was asked last, if one was. */
  function settle(id: string, text: string) {
    const last = desk.thread(id)?.messages.filter((m) => m.from === 'bot').at(-1);
    const { questions, curious } = desk.world();
    const open = questions.find((q) => q.id === last?.id);
    if (!open) return;
    desk.set({ questions: questions.filter((q) => q !== open) });
    if (open.kind !== 'curious') return;
    const asking = new Curious(curious.open, { ...curious.known });
    asking.answer('owner', 'owner', text);
    desk.set({ curious: { open: asking.open, known: { ...asking.known } } });
  }

  return {
    subscribe: desk.subscribe,
    world: desk.world,
    save: desk.save,
    sync,
    used: () => alone.used(),

    /** Sends to the assistant, or straight to a model on the computer when `by` names one. */
    send(said: Said, by?: Choice) {
      const id = desk.here();
      settle(id, said.text);
      if (!by) return turns.send(id, said);
      const files = said.files?.map((f, index) => ({ name: f.name, size: f.size, sha256: '', index }));
      const mine = desk.add(id, { id: deps.uuid(), from: 'you', at: deps.now(), text: said.text, ...(said.voice ? { voice: said.voice } : {}), ...(files?.length ? { files } : {}) });
      const { voice } = said;
      const start = (text: string) => works.start(id, text.slice(0, 80), text, said.files ?? [], by);
      if (!voice) return start(said.text);
      // A computer takes words, so the phone hears it first.
      return turns.hear(id, mine.id, voice).then(({ text }) => start(text)).catch((e: unknown) => void desk.say(id, e instanceof Error ? e.message : 'I could not hear that.', { failed: true }));
    },
    /** Stops a reply, or the work on the computer behind it. */
    async stop(message: string) {
      const work = desk.world().works.find((w) => w.message === message && w.state === 'running');
      if (work?.job) await deps.computers()?.stop(work.job);
      else turns.stop(message);
    },
    newChat: () => desk.open(null),
    async open(id: string) {
      if (desk.thread(id)) {
        desk.open(id);
        works.seen(id);
      }
      const listed = desk.world().listed.find((l) => l.id === id);
      if (listed && (desk.thread(id)?.rev ?? 0) < listed.rev) await pull(listed);
      if (!desk.thread(id)) throw new Error('This conversation is not on the phone, and it is no longer in your account.');
      desk.open(id);
    },
    async remove(id: string) {
      if (desk.world().listed.some((l) => l.id === id)) await deps.account()?.remove(id);
      const { threads, listed, current } = desk.world();
      desk.set({ threads: threads.filter((t) => t.id !== id), listed: listed.filter((l) => l.id !== id) });
      if (current === id) desk.open(null);
    },
    seen: works.seen,

    /** The person says yes to one stored call, once. It runs exactly as it was shown. */
    async approve(id: number) {
      const item = desk.approved(id);
      if (!item) throw new Error('That question is no longer open.');
      const thread = item.thread && desk.thread(item.thread) ? item.thread : desk.here();
      const args = (item.args ?? {}) as Record<string, unknown>;
      // Written before it runs: a yes counts once even if the app dies now.
      await desk.save();
      if (item.tool === WORK) {
        await works.start(thread, String(args.title), String(args.task), (item.files ?? []).map(deps.file));
        return;
      }
      const apps = deps.apps();
      if (!apps) throw new Error('Your Composio key is not there any more. Add it in Settings.');
      const slug = slugOf(item.tool);
      const ran = await apps.run('all', slug, args).catch((e: unknown) => ({ ok: false, text: e instanceof Error ? e.message : 'it did not work' }));
      desk.log(spoken(slug), ran.ok ? 'You said yes, and it is done.' : 'You said yes, and it did not work.', ran.ok ? 'done' : 'failed');
      void turns.goOn(thread, `(They said yes to ${spoken(slug)} with ${JSON.stringify(args as Json)}. ${ran.ok ? 'It is done.' : 'It did not work.'} Tell them in a few words, and go on if something is left of what they asked.)\n${outside(slug, ran.text)}`, 2);
    },
    refuse(id: number) {
      const item = desk.approved(id);
      if (item) desk.log(item.tool === WORK ? 'Work for the computer' : spoken(slugOf(item.tool)), 'You said no.');
    },
    /** An answer given under Needs you is a message in the conversation the question came from. */
    answer(question: string, text: string) {
      const asked = desk.world().questions.find((q) => q.id === question);
      if (!asked) return;
      const thread = desk.thread(asked.thread) ? asked.thread : desk.here();
      desk.set({ questions: desk.world().questions.filter((q) => q !== asked) });
      if (asked.kind === 'curious') {
        const { curious } = desk.world();
        const asking = new Curious(curious.open, { ...curious.known });
        asking.answer('owner', 'owner', text);
        desk.set({ curious: { open: asking.open, known: { ...asking.known } } });
      }
      return turns.send(thread, { text: desk.thread(thread)?.messages.at(-1)?.id === asked.id ? text : `“${asked.text}” ${text}` });
    },
    /** Not now, and not again. */
    dismiss(question: string) {
      const { questions, curious } = desk.world();
      const asked = questions.find((q) => q.id === question);
      desk.set({ questions: questions.filter((q) => q !== asked), ...(asked?.kind === 'curious' ? { curious: { ...curious, open: null } } : {}) });
    },
    /** Coming back from the page where an app is connected. */
    async connected() {
      const waiting = desk.world().questions.filter((q) => q.kind === 'connect');
      const apps = deps.apps();
      if (!waiting.length || !apps) return;
      for (const q of waiting) {
        const found = await apps.apps(q.app).catch(() => []);
        if (!found.some((a) => a.slug === q.app && a.connected)) continue;
        desk.set({ questions: desk.world().questions.filter((x) => x.id !== q.id) });
        void turns.goOn(desk.thread(q.thread) ? q.thread : desk.here(), `(They have connected ${q.app}. Go on with what they wanted from it. If they wanted nothing yet, look at what is new there, tell them the one thing that matters most, and keep an eye on it.)`, 0);
      }
    },
    stopKeeping(id: string) {
      const { reminders, watches } = desk.world();
      desk.set({ reminders: reminders.filter((r) => r.id !== id), watches: watches.filter((w) => w.id !== id) });
      deps.schedule(desk.world().reminders);
    },
    pause: (paused: boolean) => desk.set({ paused }),
    /** Only the person does this: its limits for today could not be read, and start over. */
    startDayOver: () => desk.set({ ledger: null }),
    looked: () => desk.set({ works: desk.world().works.map((w) => (w.state === 'running' ? w : { ...w, seen: true })) }),

    /** What it does by itself, when it is time. Runs one at a time, however often it is called. */
    tick(): Promise<void> {
      return (ticking ??= (async () => {
        // Each on its own: one that fails does not stop what comes after it.
        await sync().catch(() => {});
        await alone.tick().catch(() => {});
        await desk.save();
      })().finally(() => (ticking = null)));
    },

    /**
     * Somebody signed in. What was said before that becomes theirs. `false`: this phone's world is another person's, so
     * another assistant has to be made for this one.
     */
    async adopt(user: string): Promise<boolean> {
      const { owner } = desk.world();
      if (owner && owner !== user) return false;
      desk.set({ owner: user });
      await desk.save();
      works.resume();
      return true;
    },
    /** What is under way changes nothing any more, here or in the account. */
    close: desk.close,
    resume: works.resume,
  };
}
export type Assistant = Awaited<ReturnType<typeof assistant>>;
