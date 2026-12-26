import { type Bot, DEFAULT, paused, perDay, policy, problems } from '../bot/bot';
import { Curious } from '../bot/curious';
import { QUIET_TO } from '../bot/pacing';
import { outside, system } from '../bot/prompt';
import type { Json } from '../bot/rust';
import type { Verdict } from '../bot/unattended';
import { checkKey } from '../bot/watch';
import { isSlug, leads, OWN_READS, reads, ruled, slugOf, WORK } from './apps';
import { nameOf } from '../logic/language';
import { clockOf, type Desk } from './desk';
import type { Hands } from './hands';
import type { Turn as Line } from './sarvam';
import type { News } from './world';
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
/** Calls a day about what they asked to be called about: a watch gone wild must end too. */
const MOST_ASKED = 12;
/** The most one run may take. An app that is closed in the middle of it loses these, and not the day. */
const RUN_STEPS = 12;
/** Steps beyond the day's own, for what they asked to be called about. */
const ASKED_STEPS = 50;
/** Longer than a night. A call kept back this long is only told. */
const STALE_MS = 12 * 60 * 60_000;
const own = (name: string) => `mcp__superbot__${name}`;
const RECALL = MEMORY.filter((t) => t.name === 'recall');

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

  /**
   * Whether what it wants to say may go out now. If not now it is kept for later. `asked`: they told it to call about this,
   * so neither the hour nor what it said unasked that day keeps it back.
   */
  function deliver(thread: string, given: string, asked = false, at = deps.now()): boolean {
    const text = withoutCall(given);
    if (isNothing(text)) return false;
    const { day: now } = clockOf(deps.now());
    const { rang } = desk.world();
    const { times, asked: before = 0 } = rang?.day === now ? rang : { times: 0 };
    const wanted = asked && callsFor(given) && before < MOST_ASKED;
    const call = wanted || (callsFor(given) && times < MOST_CALLS);
    // What it said today already does not keep back something urgent.
    const say = desk.limits((ledger, day, minute) => ledger.speak(day, wanted ? QUIET_TO : minute, text, wanted ? Infinity : perDay(bot()) + (call ? MOST_CALLS : 0)));
    if (say === 'Hold') desk.set({ held: [...desk.world().held, { thread, text: given, at }].slice(-MOST_HELD) });
    if (say !== 'Now') return false;
    const into = desk.thread(thread) ? thread : desk.here();
    desk.say(into, text, { outside: 2 });
    if (call) desk.set({ rang: { day: now, times: times + (wanted ? 0 : 1), asked: before + (wanted ? 1 : 0) } });
    if (call || deps.looking() !== into) deps.notify({ title: 'Superbot', body: text, thread: into, ...(call ? { call: wanted ? ('asked' as const) : ('urgent' as const) } : {}) });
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
    // First what they asked to be called about: it has steps left when the rest waits for tomorrow.
    for (const news of [...desk.world().news].sort((a, b) => Number(!!b.call) - Number(!!a.call))) {
      const old = deps.now() - news.at > NEWS_MS;
      const trigger = 'trigger' in news ? news.trigger : changed(news.about, news.before, news.after, news.call);
      // Without a connection the others would not fare better: they wait for the next time.
      if (!old && !(await wake(news.thread, trigger, news.about, news.title, news.call))) return;
      desk.set({ news: desk.world().news.filter((n) => n !== news) });
      await desk.save();
    }
  }

  /**
   * Runs the model once on something that happened. What it says is delivered; what it wants to do is asked. `false`: it
   * could not, and this waits.
   */
  async function wake(thread: string, trigger: string, about: string, title: string, asked?: boolean): Promise<boolean> {
    const sarvam = deps.sarvam();
    const me = bot();
    if (!sarvam || stopped() || problems(me).length) return false;
    const left = desk.limits((ledger, day) => ledger.reserve(day, Math.min(me.daily_steps + (asked ? ASKED_STEPS : 0), ledger.used(day) + RUN_STEPS)));
    if (!left) return false;
    // Spent until given back, so a run that dies over and over still comes to an end.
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
      desk.log(title, deliver(thread, text, asked) ? 'Told you.' : isNothing(text) ? 'Nothing worth telling.' : 'Kept for later.', 'done', thread);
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

  const arriving = new Map<string, Promise<string | null>>();
  /** What they asked to be called about is done now, once, however often this is asked. `null`: there is nothing to say. */
  function arrive(id: string): Promise<string | null> {
    const had = arriving.get(id);
    if (had) return had;
    const r = desk.world().reminders.find((x) => x.id === id);
    if (!r) return Promise.resolve(null);
    const into = desk.thread(r.thread) ? r.thread : desk.here();
    const going = turns.goOn(into, due(r.text, !!r.call), 0, r.call ? 'en-IN' : undefined).then(({ text, failed }) => {
      desk.set({ reminders: desk.world().reminders.filter((x) => x.id !== id) });
      desk.log(r.text, r.call ? 'Called you.' : 'Reminded you.', failed ? 'failed' : 'done', into);
      return failed ? null : text;
    });
    arriving.set(id, going);
    return going;
  }

  function reminders() {
    const now = deps.now();
    const come = desk.world().reminders.filter((r) => r.at <= now);
    const plain = come.filter((r) => !((r.call || r.first) && deps.sarvam()));
    for (const r of come) if (!plain.includes(r)) void arrive(r.id).catch(() => {});
    if (!plain.length) return;
    desk.set({ reminders: desk.world().reminders.filter((r) => !plain.includes(r)) });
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
    for (const h of waiting) deliver(h.thread, deps.now() - (h.at ?? 0) > STALE_MS ? withoutCall(h.text) : h.text, false, h.at);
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
      if (!change) continue;
      // The ledger knows a look by its tool and arguments, so what others watch with the same one changed as well.
      const all = desk.world().watches.filter((x) => checkKey(x) === checkKey(w));
      const why = all.map((x) => x.why).join('; ');
      const call = all.find((x) => x.call);
      tell({ key: `watch:${w.id}`, at: deps.now(), thread: (call ?? w).thread, about: why, title: why, ...(call ? { call: true } : {}), before: outside(slug, change.before), after: outside(slug, change.after) });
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
    if (stopped() || !deps.memory() || !last || deps.now() - last < SETTLED_MS || world.questions.some((q) => q.kind !== 'connect' && q.kind !== 'place')) return;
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
      tell({ key: `work:${id}`, at: deps.now(), thread: work.thread, trigger: finished(work.title, outside('computer', result.text.slice(0, 6000))), about: work.title, title: work.title });
      await think();
    },
    used: () => desk.limits((ledger, now) => ledger.used(now)),
  };
}
