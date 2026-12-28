import { type Bot, DEFAULT, paused, perDay, policy, problems } from '../bot/bot';
import { Curious } from '../bot/curious';
import { QUIET_TO } from '../bot/pacing';
import { outside, system } from '../bot/prompt';
import type { Json } from '../bot/rust';
import type { Verdict } from '../bot/unattended';
import { isSlug, leads, OWN_READS, reads, ruled, slugOf, WORK } from './apps';
import { nameOf } from '../logic/language';
import { afterDue } from '../logic/repeat';
import { crossed as crossedOf, step as stepOf } from '../logic/geofence';
import { clockOf, type Desk } from './desk';
import type { Hands } from './hands';
import type { Turn as Line } from './sarvam';
import type { News, Placed } from './world';
import { translates, written } from './tongue';
import { FIND_APPS, MEMORY, START_WORK, USE_APP } from './tools';
import { keeping, type Turns } from './turns';
import { AHEAD, callsFor, changed, due, finished, isNothing, morning, PERSONA, SUBJECTS, today, withoutCall } from './words';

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

  function offered() {
    return [...(deps.memory() ? RECALL : []), ...(deps.apps() ? [FIND_APPS, USE_APP] : []), ...(deps.computers() ? [START_WORK] : [])];
  }

  /** Kept until it was thought about. News of a kind that still waits becomes one, from the first `before` to the last `after`. */
  function tell(news: News) {
    const was = desk.world().news.find((n) => n.key === news.key);
    const next = was && 'before' in was && 'before' in news ? { ...news, before: was.before } : news;
    desk.set({ news: [...desk.world().news.filter((n) => n.key !== news.key), next].slice(-MOST_NEWS) });
  }

  async function think() {
    for (const news of desk.world().news) {
      const old = deps.now() - news.at > NEWS_MS;
      const trigger = 'trigger' in news ? news.trigger : changed(news.about, news.before, news.after);
      // Without a connection the others would not fare better: they wait for the next time.
      if (!old && !(await wake(news.thread, trigger, news.about, news.title))) return;
      desk.set({ news: desk.world().news.filter((n) => n !== news) });
      await desk.save();
    }
  }

  /**
   * Runs the model once on something that happened. What it says is delivered; what it wants to do is asked. `false`: it
   * could not, and this waits.
   */
  async function wake(thread: string, trigger: string, about: string, title: string): Promise<boolean> {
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
      desk.log(title, deliver(thread, text) ? 'Told you.' : isNothing(text) ? 'Nothing worth telling.' : 'Kept for later.', 'done', thread);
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

  /**
   * Where the phone is, against the places it waits for. One they just reached becomes a reminder due now, so it comes the
   * way one at a time does, then it is gone. Where they are is asked only while one waits, and stays on the phone.
   */
  async function places() {
    if (!desk.world().placed.length) return;
    const here = await deps.where().catch(() => null);
    if (!here || desk.closed()) return;
    void reach(desk.world().placed.map((p) => ({ p, ...stepOf(p, p.inside, here) })));
  }

  /** The phone itself said they came to one of the places, or left it, while the app may have been closed. */
  async function crossed(id: string, entered: boolean): Promise<void> {
    const p = desk.world().placed.find((x) => x.id === id);
    if (!p || desk.closed()) return;
    await reach(desk.world().placed.map((x) => (x === p ? { p: x, ...crossedOf(x.inside, entered) } : { p: x, inside: x.inside, entered: false })));
  }

  /** What it found out and said for each that came: waited for only when the phone woke the app for it. */
  function reach(looked: { p: Placed; inside: boolean | undefined; entered: boolean }[]): Promise<unknown> {
    const now = deps.now();
    const come = looked.filter((x) => x.entered).map((x) => x.p);
    desk.set({
      placed: looked.filter((x) => !x.entered).map((x) => ({ ...x.p, ...(x.inside === undefined ? {} : { inside: x.inside }) })),
      ...(come.length ? { reminders: [...desk.world().reminders, ...come.map(({ id, thread, text, call, first }) => ({ id, thread, at: now, text, ...(call ? { call } : {}), ...(first ? { first } : {}) }))].sort((a, b) => a.at - b.at) } : {}),
    });
    // The phone had nothing planned for these, so it is told here: a ring for a call, a note for the rest.
    const said = come.map((r) => {
      const into = desk.thread(r.thread) ? r.thread : desk.here();
      if (r.call) return (deps.sarvam() ? arrive(r.id) : Promise.resolve(null)).catch(() => null).then((found) => deps.notify({ title: 'Superbot', body: found ?? r.text, thread: into, call: 'asked' }));
      if (!(r.first && deps.sarvam()) && deps.looking() !== into) deps.notify({ title: 'Reminder', body: r.text, thread: into });
      return r.first && deps.sarvam() ? arrive(r.id).catch(() => null) : null;
    });
    if (come.length) reminders();
    return Promise.all(said);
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
      if (change) tell({ key: `watch:${w.id}`, at: deps.now(), thread: w.thread, about: w.why, title: w.why, before: outside(slug, change.before), after: outside(slug, change.after) });
      if (stopped()) return;
    }
  }

  function day() {
    const { day: now, minute } = clockOf(deps.now());
    const world = desk.world();
    if (minute < QUIET_TO || world.morning >= now || stopped() || !deps.sarvam()) return;
    if (!deps.memory() && !world.watches.length && !world.reminders.length && !world.placed.length) return;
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
    crossed,
    async tick() {
      await places();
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
      tell({ key: `work:${id}`, at: deps.now(), thread: work.thread, trigger: finished(work.title, outside('computer', result.text.slice(0, 6000))), about: work.title, title: work.title });
      await think();
    },
    used: () => desk.limits((ledger, now) => ledger.used(now)),
  };
}
