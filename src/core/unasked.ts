import { type Bot, DEFAULT, paused, perDay, policy, problems } from '../bot/bot';
import { Curious } from '../bot/curious';
import { QUIET_TO } from '../bot/pacing';
import { outside, system } from '../bot/prompt';
import type { Json } from '../bot/rust';
import type { Verdict } from '../bot/unattended';
import { isSlug, leads, OWN_READS, reads, ruled, slugOf, WORK } from './apps';
import { nameOf } from '../logic/language';
import { begun, resting, onCard, stepped } from '../logic/chains';
import { afterDue } from '../logic/repeat';
import { clockOf, type Desk } from './desk';
import type { Hands } from './hands';
import type { Turn as Line } from './sarvam';
import type { Chain, News, Reminder, Waits } from './world';
import { translates, written } from './tongue';
import { FIND_APPS, MEMORY, PLANS, START_WORK, USE_APP } from './tools';
import { keeping, type Turns } from './turns';
import { AHEAD, callsFor, chained, changed, due, finished, isNothing, morning, PERSONA, remindedThen, stepBefore, SUBJECTS, today, withoutCall } from './words';

const ID = 'superbot';
const MOST_HELD = 20;
/** It does not break in with a question of its own while they are talking. */
const SETTLED_MS = 20 * 60_000;
const NEWS_MS = 36 * 60 * 60_000;
const MOST_NEWS = 20;
/** Calls a day without being asked to: what it reads comes from others, who may want its attention. */
const MOST_CALLS = 2;
const own = (name: string) => `mcp__superbot__${name}`;
const RECALL = MEMORY.filter((t) => t.name === 'recall');
/** Offered only for a step of a chain they asked for: it reaches nobody but them. */
const REMIND = PLANS.filter((t) => t.name === 'remind');
/** How early a call screen may ask for a reminder that comes again. */
const EARLY_MS = 60 * 60_000;

/** What it does with nobody asking. Every model request and tool call goes through the bot's own rules (`src/bot`). */
export function unasked(desk: Desk, hands: Hands, turns: Turns) {
  const { deps } = desk;
  const mark = (name: string) => name === 'paused' && desk.world().paused;
  const stopped = () => paused(mark, ID);

  /** `chain`: a run for what they asked to come next, which may also set them a reminder. */
  function bot(chain = false): Bot {
    const { tools, watches } = desk.world();
    return {
      ...DEFAULT, id: ID, name: 'Superbot', persona: PERSONA, model: deps.brain(), daily_steps: deps.steps(),
      read_tools: [...OWN_READS, ...(chain ? [own('remind')] : []), ...tools.read], act_tools: [WORK, ...tools.act],
      checks: watches.map(({ tool, args, every_minutes }) => ({ tool, args, every_minutes })),
      language: translates(deps.language()) ? 'English' : nameOf(deps.language()),
    };
  }

  /** Whether what it wants to say may go out now. If not now it is kept for later. */
  function deliver(thread: string, given: string): boolean {
    const text = withoutCall(given);
    if (isNothing(text)) return false;
    const { day: now } = clockOf(deps.now());
    const { rang } = desk.world();
    const times = rang?.day === now ? rang.times : 0;
    const call = callsFor(given) && times < MOST_CALLS;
    // What it said today already does not keep back something urgent.
    const say = desk.limits((ledger, day, minute) => ledger.speak(day, minute, text, perDay(bot()) + (call ? MOST_CALLS : 0)));
    if (say === 'Hold') desk.set({ held: [...desk.world().held, { thread, text: given }].slice(-MOST_HELD) });
    if (say !== 'Now') return false;
    const into = desk.thread(thread) ? thread : desk.here();
    desk.say(into, text, { outside: 2 });
    if (call) desk.set({ rang: { day: now, times: times + 1 } });
    if (call || deps.looking() !== into) deps.notify({ title: 'Superbot', body: text, thread: into, ...(call ? { call: 'urgent' as const } : {}) });
    return true;
  }

  function offered(chain: boolean) {
    return [...(deps.memory() ? RECALL : []), ...(deps.apps() ? [FIND_APPS, USE_APP] : []), ...(deps.computers() ? [START_WORK] : []), ...(chain ? REMIND : [])];
  }

  /** Kept until it was thought about. News of a kind that still waits becomes one, from the first `before` to the last `after`. */
  function tell(news: News) {
    const was = desk.world().news.find((n) => n.key === news.key);
    const next = was && 'before' in was && 'before' in news ? { ...news, before: was.before } : news;
    desk.set({ news: [...desk.world().news.filter((n) => n.key !== news.key), next].slice(-MOST_NEWS) });
  }

  const setChain = (id: string, chain: Chain | null) => desk.set({ chains: desk.world().chains.flatMap((c) => (c.id !== id ? [c] : chain ? [chain] : [])) });

  /** The step of a chain this news runs, as it is now. `null`: none, because it was stopped, is busy, or this came late. */
  function current(ref: NonNullable<News['chain']>): Chain | null {
    const chain = desk.world().chains.find((c) => c.id === ref.id);
    if (!chain) return null;
    // Set off anew. One time at a time: while one is under way, what sets it off again is only news.
    if (ref.run === 0) {
      if (!resting(chain) && chain.run > 0) return null;
      const now = begun(chain, deps.now());
      setChain(chain.id, now);
      return now;
    }
    if (ref.run !== chain.run) return null;
    const now = { ...chain, waits: undefined };
    setChain(chain.id, now);
    return now;
  }

  /** What is left of this time does not run. One that is set off again waits for that. */
  function end(chain: Chain, why: string, state: 'done' | 'failed' = 'done') {
    const now = desk.world().chains.find((c) => c.id === chain.id);
    if (!now || now.run !== chain.run) return;
    setChain(chain.id, now.again ? { ...now, next: 0, waits: undefined } : null);
    desk.log(`Chain stopped: ${now.when}`, why, state, now.thread);
  }

  /** The next step runs now: what it waited for is done. */
  function proceed(chain: Chain, why: string) {
    tell({ key: `chain:${chain.id}`, at: deps.now(), thread: chain.thread, about: chain.when, title: chain.when, trigger: why, chain: { id: chain.id, run: chain.run } });
  }

  /** After a step ran: what it left decides what the next step waits for. */
  function stepDone(chain: Chain, card: Waits | undefined, quiet: boolean) {
    const now = desk.world().chains.find((c) => c.id === chain.id);
    if (!now || now.run !== chain.run) return;
    const step = `Step ${now.next + 1} of ${now.steps.length}`;
    // It was not what they meant: nothing more runs this time.
    if (quiet && !card) {
      if (now.next || !now.again) end(now, `${step} found nothing to do, so the rest did not run.`);
      else setChain(now.id, { ...now, waits: undefined });
      return;
    }
    const carried = desk.world().reminders.find((r) => r.chain === now.id && r.run === now.run);
    const after = stepped(now, card ?? (carried ? { kind: 'reminder', id: carried.id } : undefined), deps.now());
    setChain(now.id, after);
    desk.log(`Chain: ${step} done`, now.steps[now.next] ?? '', 'done', now.thread);
    if (!after || after.next === 0) desk.log(`Chain done: ${now.when}`, `${card ? 'The last step waits for your yes.' : 'Every step ran.'}${now.again ? ' It runs again the next time.' : ''}`, 'done', now.thread);
    else if (!after.waits) proceed(after, stepBefore());
  }

  /** It took one news at a time, oldest first, so that steps of a chain that follow one another run in this same look. */
  async function thinkOnce() {
    for (let n = 0; n < MOST_NEWS * 2; n++) {
      const news = desk.world().news[0];
      if (!news) return;
      const drop = () => desk.set({ news: desk.world().news.filter((x) => x !== news) });
      const old = deps.now() - news.at > NEWS_MS;
      const chain = news.chain ? current(news.chain) : null;
      // Only a step of a chain, and that chain was stopped or has moved on.
      if (news.chain && !chain && news.key.startsWith('chain:')) {
        drop();
        continue;
      }
      if (old) {
        if (chain) end(chain, 'It came too late, so the rest did not run.', 'failed');
        drop();
        continue;
      }
      const base = 'trigger' in news ? news.trigger : changed(news.about, news.before, news.after);
      const trigger = chain ? `${base}\n${chained(chain.when, chain.steps, chain.next)}` : base;
      const title = chain ? `Step ${chain.next + 1} of ${chain.steps.length}: ${chain.steps[chain.next]}` : news.title;
      // Without a connection the others would not fare better: they wait for the next time.
      if (!(await wake(news.thread, trigger, news.about, title, chain ?? undefined))) return;
      drop();
      await desk.save();
    }
  }
  let thinking: Promise<void> | null = null;
  const think = () => (thinking ??= thinkOnce().finally(() => (thinking = null)));

  /**
   * Runs the model once on something that happened. What it says is delivered; what it wants to do is asked. `false`: it
   * could not, and this waits.
   */
  async function wake(thread: string, trigger: string, about: string, title: string, chain?: Chain): Promise<boolean> {
    const sarvam = deps.sarvam();
    const me = bot(!!chain);
    const carry = chain ? { id: chain.id, run: chain.run } : undefined;
    if (!sarvam || stopped() || problems(me).length) return false;
    const left = desk.limits((ledger, day) => ledger.reserve(day, me.daily_steps));
    if (!left) return false;
    // Spent until given back, so a run that dies cannot start the day over.
    await desk.save();
    const run = policy(me, left, stopped);
    let text = '';
    let done = true;
    try {
      const beside = await deps.memory()?.beside({ request: about, history: '', thread, begins: true });
      const talk: Line[] = [
        { role: 'system', content: [system(me), today(deps.now()), keeping(desk), beside?.standing, beside?.recalled].filter(Boolean).join('\n\n') },
        { role: 'user', content: trigger },
      ];
      while (run.takeStep()) {
        const thought = await sarvam.think(me.model, talk, offered(!!chain));
        text = thought.text;
        if (!thought.calls.length) break;
        const calls = thought.calls.map((call) => {
          const slug = call.args?.tool;
          if (call.name !== 'use_app' || !isSlug(slug)) return { call, tool: own(call.name), args: (call.args ?? {}) as Json };
          const tool = ruled(slug);
          // Met for the first time in this run: it is sorted before it is judged.
          if (!run.offers(tool)) (reads(slug) ? (run.read as Set<string>) : (run.act as Set<string>)).add(tool);
          return { call, tool, args: (call.args?.args ?? {}) as Json };
        });
        const verdicts = run.admit(calls);
        if (run.halted()) break;
        talk.push(thought.turn);
        for (const [i, one] of calls.entries()) {
          talk.push({ role: 'tool', tool_call_id: one.call.id, content: run.halted() ? 'Not done.' : await look(thread, one.tool, one.args, verdicts[i]!, (verdict) => run.halt(verdict, one.tool, one.args), carry) });
        }
        if (run.halted()) break;
      }
    } catch {
      done = false;
    }
    desk.limits((ledger) => ledger.refund(run.stepsLeft));
    if (desk.closed()) return false;
    if (!done) return false;
    const halt = run.halted();
    let card: Waits | undefined;
    if (halt?.verdict === 'NeedsYou') {
      const why = isNothing(withoutCall(text)) ? 'It thinks this is the next step.' : withoutCall(text);
      const item = desk.needs(halt.tool, halt.args, thread, chain ? `${title}. ${why}` : why);
      card = { kind: 'yes', item, thread, tool: halt.tool };
      desk.log('Wants to do something', withoutCall(text) || slugOf(halt.tool), 'done', thread);
    } else if (halt?.verdict !== 'Paused') {
      if (translates(deps.language()) && !isNothing(withoutCall(text))) text = `${callsFor(text) ? 'CALL: ' : ''}${(await written(sarvam, withoutCall(text), deps.language())).text}`;
      desk.log(title, deliver(thread, text) ? 'Told you.' : isNothing(text) ? 'Nothing worth telling.' : 'Kept for later.', 'done', thread);
    }
    const carried = chain && desk.world().reminders.some((r) => r.chain === chain.id && r.run === chain.run);
    if (chain && halt?.verdict !== 'Paused') stepDone(chain, card, isNothing(withoutCall(text)) && !carried);
    await desk.save();
    return halt?.verdict !== 'Paused';
  }

  /** One admitted call. All of them only look, but for a reminder for the person in a chain. */
  async function look(thread: string, tool: string, args: Json, verdict: Verdict, halt: (verdict: Verdict) => void, chain?: { id: string; run: number }): Promise<string> {
    if (verdict !== 'Run') return 'Error: that is not one of your tools.';
    const given = args as Record<string, unknown>;
    try {
      if (tool === own('recall')) return (await deps.memory()?.recall(given))?.text ?? 'Nothing found.';
      if (tool === own('remind')) {
        // Only a plain one: what was read here came from outside, so it may not ring them or run a turn of its own later.
        const plain = { text: given.text, in_minutes: given.in_minutes, at: given.at };
        const done = await hands.use({ thread, heard: { lines: [], answered: [] }, files: [], outside: 2, chain }, 'remind', plain);
        if (!done.failed) desk.log(done.step, 'Set as a step of what you asked for.', 'done', thread);
        return done.text;
      }
      const apps = deps.apps();
      if (!apps) return 'Error: no apps are connected.';
      if (tool === own('find_app_tools')) return outside('apps', await apps.find(String(given.need ?? '')));
      // Everything it reads here came from outside, so it may not carry any of it to an address.
      if (leads(given)) {
        halt('NeedsYou');
        return 'Not done.';
      }
      const ran = await apps.run('look', slugOf(tool), given);
      if (!ran.ok && ran.refused) {
        hands.met(slugOf(tool), false);
        halt('NeedsYou');
        return 'Not done.';
      }
      if (ran.ok) hands.met(slugOf(tool), true);
      return outside(slugOf(tool), ran.text);
    } catch (error) {
      return `Error: ${error instanceof Error ? error.message : 'it did not work'}`;
    }
  }

  /** Each reminder's run, with the time it ran for: one that comes again runs anew at its next time. */
  const arriving = new Map<string, { at: number; going: Promise<string | null> }>();
  /** What they asked to be called about is done now, once, however often this is asked. `null`: there is nothing to say. */
  function arrive(id: string): Promise<string | null> {
    const had = arriving.get(id);
    const r = desk.world().reminders.find((x) => x.id === id);
    // Moved on to its next time already: this was the one that just ran.
    if (had && (!r || r.at === had.at || r.at > deps.now())) return had.going;
    if (!r) return Promise.resolve(null);
    // One that comes again is not run a day early because a call screen opened late.
    if (r.every && r.at - deps.now() > EARLY_MS) return Promise.resolve(null);
    const into = desk.thread(r.thread) ? r.thread : desk.here();
    const going = turns.goOn(into, due(r.text, !!r.call), 0, r.call ? 'en-IN' : undefined).then(({ text, failed }) => {
      desk.set({ reminders: afterDue(desk.world().reminders, id, deps.now()) });
      if (r.every) deps.schedule(desk.world().reminders);
      desk.log(r.text, r.call ? 'Called you.' : 'Reminded you.', failed ? 'failed' : 'done', into);
      came(r, failed ? r.text : text);
      return failed ? null : text;
    });
    arriving.set(id, { at: r.at, going });
    return going;
  }

  function reminders() {
    const now = deps.now();
    const come = desk.world().reminders.filter((r) => r.at <= now);
    const plain = come.filter((r) => !((r.call || r.first) && deps.sarvam()));
    for (const r of come) if (!plain.includes(r)) void arrive(r.id).catch(() => {});
    if (!plain.length) return;
    desk.set({ reminders: plain.reduce((left, r) => afterDue(left, r.id, now), desk.world().reminders) });
    if (plain.some((r) => r.every)) deps.schedule(desk.world().reminders);
    // The phone rang it by itself; this puts it in the conversation. It was asked for, so it is not paced.
    for (const r of plain) {
      const into = desk.thread(r.thread) ? r.thread : desk.here();
      desk.say(into, `Reminder: ${r.text}`);
      desk.log(r.text, 'Reminded you.', 'done', into);
      came(r, r.text);
    }
  }

  /** A reminder came: a chain it sets off starts, and a step that waits for it goes on. */
  function came(r: Reminder, said: string) {
    const chain = r.chain && desk.world().chains.find((c) => c.id === r.chain);
    if (!chain) return;
    if (r.run === undefined) tell({ key: `chain:${chain.id}`, at: deps.now(), thread: chain.thread, about: chain.when, title: chain.when, trigger: remindedThen(said), chain: { id: chain.id, run: 0 } });
    else if (r.run === chain.run) proceed(chain, stepBefore(said));
  }

  function held() {
    const waiting = desk.world().held;
    if (!waiting.length || stopped()) return;
    desk.set({ held: [] });
    for (const h of waiting) deliver(h.thread, h.text);
  }

  async function checks() {
    const apps = deps.apps();
    const { read } = desk.world().tools;
    // What turned out to change things is not looked at any more: a bot with such a check must not run at all.
    const bad = desk.world().watches.filter((w) => !read.includes(w.tool));
    if (bad.length) desk.set({ watches: desk.world().watches.filter((w) => read.includes(w.tool)) });
    for (const w of bad) desk.log(`Stopped: ${w.why}`, 'That tool does more than read.', 'failed');
    if (!apps || stopped() || problems(bot()).length) return;
    for (const w of desk.world().watches) {
      if (!desk.limits((ledger) => ledger.due(w, deps.now()))) continue;
      const slug = slugOf(w.tool);
      const ran = await apps.run('look', slug, w.args as Record<string, unknown>).catch(() => null);
      if (ran && !ran.ok && ran.refused) hands.met(slug, false);
      const change = desk.limits((ledger) => ledger.saw(w, ran?.ok ? ran.text : null, deps.now()));
      // In one write with what the ledger now takes for seen, so it is not lost if thinking about it fails.
      const chain = w.chain && desk.world().chains.some((c) => c.id === w.chain) ? { chain: { id: w.chain, run: 0 } } : {};
      if (change) tell({ key: `watch:${w.id}`, at: deps.now(), thread: w.thread, about: w.why, title: w.why, before: outside(slug, change.before), after: outside(slug, change.after), ...chain });
      if (stopped()) return;
    }
  }

  function day() {
    const { day: now, minute } = clockOf(deps.now());
    const world = desk.world();
    if (minute < QUIET_TO || world.morning >= now || stopped() || !deps.sarvam()) return;
    if (!deps.memory() && !world.watches.length && !world.reminders.length) return;
    desk.set({ morning: now });
    tell({ key: 'morning', at: deps.now(), thread: world.current ?? '', trigger: morning(today(deps.now())), about: AHEAD, title: 'Looked at the day ahead' });
  }

  function curious() {
    const world = desk.world();
    const last = Math.max(0, ...world.threads.map((t) => t.at));
    if (stopped() || !deps.memory() || !last || deps.now() - last < SETTLED_MS || world.questions.some((q) => q.kind !== 'connect')) return;
    const asking = new Curious(world.curious.open, { ...world.curious.known });
    const next = SUBJECTS.find(([subject]) => !(subject in asking.known));
    if (!next) return;
    const [subject, question] = next;
    if (!desk.limits((ledger, today_, minute) => asking.ask(subject, question, ledger, today_, minute, perDay(bot())))) return;
    const thread = desk.here();
    const { id } = desk.say(thread, question);
    desk.set({
      curious: { open: asking.open, known: { ...asking.known } },
      questions: [...desk.world().questions, { kind: 'curious', subject, id, thread, at: deps.now(), text: question }],
    });
    if (deps.looking() !== thread) deps.notify({ title: 'Superbot', body: question, thread });
  }

  return {
    arrive,
    async tick() {
      reminders();
      held();
      await checks();
      day();
      await think();
      curious();
    },
    /** Work ended: is there something they should do about it? */
    async ended(id: string) {
      const work = desk.world().works.find((w) => w.id === id);
      const result = desk.thread(work?.thread ?? '')?.messages.find((m) => m.id === work?.message);
      if (!work || !result) return;
      desk.log(work.title, work.state === 'done' ? `Finished on ${work.on ?? 'your computer'}.` : 'It did not work.', work.state === 'done' ? 'done' : 'failed', work.thread);
      void deps.memory()?.write('life', [{ do: 'note', thread: work.thread, asked: work.title, result: result.text }]).catch(() => {});
      const chain = desk.world().chains.find((c) => c.waits?.kind === 'work' && c.waits.id === id);
      if (chain && work.state !== 'done') end(chain, 'The work did not finish, so the rest did not run.', 'failed');
      const next = chain && work.state === 'done' ? { chain: { id: chain.id, run: chain.run } } : {};
      tell({ key: `work:${id}`, at: deps.now(), thread: work.thread, trigger: finished(work.title, outside('computer', result.text.slice(0, 6000))), about: work.title, title: work.title, ...next });
      await think();
    },
    /**
     * They answered a card. A chain whose step waited for it goes on once it is done, waits for the work it started, or
     * stops: what they said no to, or what did not work, is not built on.
     */
    answered(item: number, card: { thread?: string; tool: string }, how: { work: string } | { ok: boolean }) {
      const chain = onCard(desk.world().chains, item, card.thread, card.tool);
      if (!chain) return;
      if ('work' in how) setChain(chain.id, { ...chain, waits: { kind: 'work', id: how.work } });
      else if (!how.ok) end(chain, 'It did not work, so the rest did not run.', 'failed');
      else if (chain.run === 0) setChain(chain.id, null);
      else {
        setChain(chain.id, { ...chain, waits: undefined });
        proceed(chain, stepBefore());
        void think().catch(() => {});
      }
    },
    refused(item: number, card: { thread?: string; tool: string }) {
      const chain = onCard(desk.world().chains, item, card.thread, card.tool);
      if (chain) end(chain, 'You said no, so the rest did not run.');
    },
    /** They asked for changes: the card that is written again in its place counts for the chain. */
    revising(item: number, card: { thread?: string; tool: string }) {
      const chain = onCard(desk.world().chains, item, card.thread, card.tool);
      if (chain?.waits?.kind === 'yes') setChain(chain.id, { ...chain, waits: { ...chain.waits, revised: true } });
    },
    used: () => desk.limits((ledger, now) => ledger.used(now)),
  };
}
