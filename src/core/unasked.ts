import { type Bot, DEFAULT, paused, perDay, policy, problems } from '../bot/bot';
import { Curious } from '../bot/curious';
import { QUIET_TO } from '../bot/pacing';
import { outside, system } from '../bot/prompt';
import type { Json } from '../bot/rust';
import type { Verdict } from '../bot/unattended';
import { isSlug, leads, OWN_READS, reads, ruled, slugOf, WORK } from './apps';
import { nameOf } from '../logic/language';
import { afterDue } from '../logic/repeat';
import { clockOf, type Desk } from './desk';
import type { Hands } from './hands';
import type { Turn as Line } from './sarvam';
import type { News } from './world';
import { translates, written } from './tongue';
import { FIND_APPS, MEMORY, START_WORK, USE_APP } from './tools';
import { keeping, type Turns } from './turns';
import { AHEAD, callsFor, changed, due, finished, isNothing, LOOKING_BACK, morning, PERSONA, review, stamp, SUBJECTS, today, withoutCall } from './words';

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
/** How early a call screen may ask for a reminder that comes again. */
const EARLY_MS = 60 * 60_000;
/** From this minute of their day it looks back at how it did. What it says then is still paced, so at night it waits for the morning. */
const EVENING = 21 * 60;
const DAY_MS = 24 * 60 * 60_000;
/** Lines of Activity it looks back at. */
const MOST_LOOKED_BACK = 40;
/** How a look back shows on Activity. */
export const LOOKED_BACK = 'Looked back at the day';

/** What it does with nobody asking. Every model request and tool call goes through the bot's own rules (`src/bot`). */
export function unasked(desk: Desk, hands: Hands, turns: Turns) {
  const { deps } = desk;
  const mark = (name: string) => name === 'paused' && desk.world().paused;
  const stopped = () => paused(mark, ID);

  function bot(): Bot {
    const { tools, watches } = desk.world();
    return {
      ...DEFAULT, id: ID, name: 'Superbot', persona: PERSONA, model: deps.brain(), daily_steps: deps.steps(),
      read_tools: [...OWN_READS, ...tools.read], act_tools: [WORK, ...tools.act],
      checks: watches.map(({ tool, args, every_minutes }) => ({ tool, args, every_minutes })),
      language: translates(deps.language()) ? 'English' : nameOf(deps.language()),
    };
  }

  /** Whether what it wants to say may go out now. If not now it is kept for later. `ask`: it is a question for them, and never rings. */
  function deliver(thread: string, given: string, ask = false): boolean {
    const text = withoutCall(given);
    if (isNothing(text)) return false;
    const { day: now } = clockOf(deps.now());
    const { rang } = desk.world();
    const times = rang?.day === now ? rang.times : 0;
    const call = !ask && callsFor(given) && times < MOST_CALLS;
    // What it said today already does not keep back something urgent.
    const say = desk.limits((ledger, day, minute) => ledger.speak(day, minute, text, perDay(bot()) + (call ? MOST_CALLS : 0)));
    if (say === 'Hold') desk.set({ held: [...desk.world().held, { thread, text: given, ...(ask ? { ask } : {}) }].slice(-MOST_HELD) });
    if (say !== 'Now') return false;
    const into = desk.thread(thread) ? thread : desk.here();
    const { id } = desk.say(into, text, { outside: 2 });
    // Answered in words in this conversation, like any question of theirs.
    if (ask) desk.set({ questions: [...desk.world().questions, { kind: 'asked', id, thread: into, at: deps.now(), text }] });
    if (call) desk.set({ rang: { day: now, times: times + 1 } });
    if (call || deps.looking() !== into) deps.notify({ title: 'Superbot', body: text, thread: into, ...(call ? { call: 'urgent' as const } : {}) });
    return true;
  }

  function offered() {
    return [...(deps.memory() ? RECALL : []), ...(deps.apps() ? [FIND_APPS, USE_APP] : []), ...(deps.computers() ? [START_WORK] : [])];
  }

  /** Kept until it was thought about. News of a kind that still waits becomes one, from the first `before` to the last `after`. */
  function tell(news: News) {
    const was = desk.world().news.find((n) => n.key === news.key);
    const next = was && 'before' in was && 'before' in news ? { ...news, before: was.before } : news;
    desk.set({ news: [...desk.world().news.filter((n) => n.key !== news.key), next].slice(-MOST_NEWS) });
  }

  let thinking: Promise<void> | null = null;
  /** One at a time, however often it is asked: a look back asked for by hand and a tick do not think twice. */
  const think = () => (thinking ??= thinkOnce().finally(() => (thinking = null)));
  async function thinkOnce() {
    for (const news of desk.world().news) {
      const old = deps.now() - news.at > NEWS_MS;
      const trigger = 'trigger' in news ? news.trigger : changed(news.about, news.before, news.after);
      // Without a connection the others would not fare better: they wait for the next time.
      if (!old && !(await wake(news.thread, trigger, news.about, news.title, news.ask === true))) return;
      desk.set({ news: desk.world().news.filter((n) => n !== news) });
      await desk.save();
    }
  }

  /**
   * Runs the model once on something that happened. What it says is delivered; what it wants to do is asked. `false`: it
   * could not, and this waits.
   */
  async function wake(thread: string, trigger: string, about: string, title: string, ask = false): Promise<boolean> {
    const sarvam = deps.sarvam();
    const me = bot();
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
        const thought = await sarvam.think(me.model, talk, offered());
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
          talk.push({ role: 'tool', tool_call_id: one.call.id, content: run.halted() ? 'Not done.' : await look(one.tool, one.args, verdicts[i]!, (verdict) => run.halt(verdict, one.tool, one.args)) });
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
    if (halt?.verdict === 'NeedsYou') {
      desk.needs(halt.tool, halt.args, thread, isNothing(withoutCall(text)) ? 'It thinks this is the next step.' : withoutCall(text));
      desk.log('Wants to do something', withoutCall(text) || slugOf(halt.tool), 'done', thread);
    } else if (halt?.verdict !== 'Paused') {
      if (translates(deps.language()) && !isNothing(withoutCall(text))) text = `${callsFor(text) ? 'CALL: ' : ''}${(await written(sarvam, withoutCall(text), deps.language())).text}`;
      desk.log(title, deliver(thread, text, ask) ? 'Told you.' : isNothing(text) ? 'Nothing worth telling.' : 'Kept for later.', 'done', thread);
    }
    await desk.save();
    return halt?.verdict !== 'Paused';
  }

  /** One admitted call. All of them only look. */
  async function look(tool: string, args: Json, verdict: Verdict, halt: (verdict: Verdict) => void): Promise<string> {
    if (verdict !== 'Run') return 'Error: that is not one of your tools.';
    const given = args as Record<string, unknown>;
    try {
      if (tool === own('recall')) return (await deps.memory()?.recall(given))?.text ?? 'Nothing found.';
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
    }
  }

  function held() {
    const waiting = desk.world().held;
    if (!waiting.length || stopped()) return;
    desk.set({ held: [] });
    for (const h of waiting) deliver(h.thread, h.text, h.ask === true);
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
      if (change) tell({ key: `watch:${w.id}`, at: deps.now(), thread: w.thread, about: w.why, title: w.why, before: outside(slug, change.before), after: outside(slug, change.after) });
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

  /**
   * Once an evening: one change to how it works for them, asked and not made. Nothing to look back on, nothing asked.
   * `asked`: they asked for it, so it does not wait for the evening and is not turned off by the switch.
   */
  function evening(asked = false): 'started' | 'nothing' | 'paused' | 'no-key' | 'not-yet' {
    const { day: now, minute } = clockOf(deps.now());
    const world = desk.world();
    if (!asked && (minute < EVENING || world.review >= now || !deps.review())) return 'not-yet';
    if (stopped()) return 'paused';
    if (!deps.sarvam()) return 'no-key';
    const since = deps.now() - DAY_MS;
    // Its own looks back are not what it looks back at.
    const lines = world.log.filter((e) => e.at > since && e.title !== LOOKED_BACK).slice(0, MOST_LOOKED_BACK).map((e) => `- ${stamp(e.at).slice(11)} ${e.title}: ${e.detail}${e.state === 'failed' ? ' (it failed)' : ''}`);
    if (!lines.length) return 'nothing';
    desk.set({ review: now });
    // What Activity holds came partly from apps, so it is data and not what they asked for.
    tell({ key: 'review', at: deps.now(), thread: world.current ?? '', trigger: review(outside('activity', lines.join('\n'))), about: LOOKING_BACK, title: LOOKED_BACK, ask: true });
    return 'started';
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
      evening();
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
      tell({ key: `work:${id}`, at: deps.now(), thread: work.thread, trigger: finished(work.title, outside('computer', result.text.slice(0, 6000))), about: work.title, title: work.title });
      await think();
    },
    used: () => desk.limits((ledger, now) => ledger.used(now)),
    /** They asked for the look back now. What came of it, as Activity shows it. */
    async lookBack(): Promise<'asked' | 'quiet' | 'held' | 'nothing' | 'paused' | 'no-key' | 'failed'> {
      const started = evening(true);
      if (started !== 'started') return started === 'not-yet' ? 'nothing' : started;
      const waits = () => desk.world().news.some((n) => n.key === 'review');
      await think();
      // A look already under way had not seen it yet.
      if (waits()) await think();
      if (waits()) return 'failed';
      const said = desk.world().log.find((e) => e.title === LOOKED_BACK)?.detail;
      return said === 'Told you.' ? 'asked' : said === 'Kept for later.' ? 'held' : 'quiet';
    },
  };
}
