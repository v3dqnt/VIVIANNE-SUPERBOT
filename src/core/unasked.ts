import { permitted } from './permissions';
import { type Bot, DEFAULT, paused, perDay, policy, problems } from '../bot/bot';
import { Curious } from '../bot/curious';
import { CURIOSITY, curiosityOf } from './curiosity';
import { maySpeak, QUIET_FROM, QUIET_TO } from '../bot/pacing';
import { outside, system } from '../bot/prompt';
import type { Json } from '../bot/rust';
import type { Unattended, Verdict } from '../bot/unattended';
import { checkKey } from '../bot/watch';
import { full, isDue, newIn, seenIn, SHOWN } from './looks';
import { isSlug, leads, OWN_READS, reads, ruled, slugOf, spoken, WORK } from './apps';
import { nameOf } from '../logic/language';
import { isOpen, overdue, settled } from '../logic/asks';
import { begun, onCard, resting, stepped } from '../logic/chains';
import { off } from '../logic/permissions';
import { afterDue } from '../logic/repeat';
import { crossed as crossedOf, step as stepOf } from '../logic/geofence';
import { clockOf, type Desk } from './desk';
import type { Hands } from './hands';
import type { Turn as Line } from './sarvam';
import type { Chain, News, Reminder, Waits, Watch, Placed } from './world';
import { translates, written } from './tongue';
import { ahead } from './ahead';
import { proposal } from './proposals';
import { FIND_APPS, MEMORY, PLANS, PROPOSE, START_WORK, USE_APP } from './tools';
import { keeping, type Turns } from './turns';
import { type How, VERDICT, verdictOf } from './verdict';
import { AHEAD, answerOf, chained, changed, due, finished, isNothing, LOOKING_BACK, morning, remindedThen, review, self, stepBefore, stamp, SUMMARY, today, UNREACHED } from './words';

const ID = 'superbot';
const MORNING = 'Looked at the day ahead';
const MOST_HELD = 20;
/** What one watch keeps of what it found. */
const MOST_FOUND = 10;
const FOUND = 2000;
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
/** Offered only for a step of a chain they asked for: it reaches nobody but them. */
const REMIND = PLANS.filter((t) => t.name === 'remind');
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

  /** `chain`: a run for what they asked to come next, which may also set them a reminder. */
  function bot(chain = false): Bot {
    const { tools, watches, revoked, wearing } = desk.world();
    return {
      ...DEFAULT, id: ID, ...self(desk.world().primeInstructions ? { name: 'Superbot', persona: desk.world().primeInstructions! } : wearing), model: deps.brain(), daily_steps: deps.steps(),
      read_tools: [...OWN_READS, ...(chain ? [own('remind')] : []), ...tools.read.filter((t) => !off(revoked, t))], act_tools: [WORK, ...tools.act.filter((t) => !off(revoked, t))],
      checks: watches.filter((w) => tools.read.includes(w.tool)).map(({ tool, args, every_minutes }) => ({ tool, args, every_minutes })),
      language: translates(deps.language()) ? 'English' : nameOf(deps.language()),
    };
  }

  /**
   * Whether what it wants to say may go out now. If not now it is kept for later. `asked`: they told it to call about this,
   * so neither the hour nor what it said unasked that day keeps it back.
   */
  function deliver(thread: string, text: string, wished: How, asked = false, about?: string, at = deps.now(), ask = false): boolean {
    // A question of its own for them never rings.
    const how: How = ask && wished === 'call' ? 'ping' : wished;
    if (how === 'quiet' || !text) return false;
    const { day: now } = clockOf(deps.now());
    const { rang } = desk.world();
    const { times, asked: before = 0 } = rang?.day === now ? rang : { times: 0 };
    const wanted = asked && how === 'call' && before < MOST_ASKED;
    const call = wanted || (!asked && how === 'call' && times < MOST_CALLS);
    // What it said today already does not keep back something urgent.
    // News of a watch is told each time: the same words about a second thing are not a repeat, and it was asked for.
    const say = desk.limits((ledger, day, minute) => about !== undefined ? maySpeak(asked && how === 'call' ? QUIET_TO : minute, 0, Infinity, false) : ledger.speak(day, asked ? QUIET_TO : minute, text, asked ? Infinity : perDay(bot()) + (call ? MOST_CALLS : 0)));
    if (say === 'Hold') desk.set({ held: [...desk.world().held, { thread, text, at, how, ...(about === undefined ? {} : { watched: true }), ...(ask ? { ask } : {}) }].slice(-MOST_HELD) });
    if (say !== 'Now') return false;
    const into = desk.thread(thread) ? thread : desk.here();
    const { id } = desk.say(into, text, { outside: 2 });
    // Answered in words in this conversation, like any question of theirs.
    if (ask) desk.set({ questions: [...desk.world().questions, { kind: 'asked', id, thread: into, at: deps.now(), text }] });
    if (about) desk.set({ told: about });
    if (call) desk.set({ rang: { day: now, times: times + (wanted ? 0 : 1), asked: before + (wanted ? 1 : 0) } });
    if (call || deps.looking() !== into) deps.notify({ title: 'Superbot', body: text, thread: into, ...(call ? { call: wanted ? ('asked' as const) : ('urgent' as const) } : {}) });
    return true;
  }

  function offered(chain: boolean) {
    return [...(deps.memory() ? RECALL : []), ...(deps.apps() ? [FIND_APPS, USE_APP, PROPOSE] : []), ...(deps.computers() ? [START_WORK] : []), ...(chain ? REMIND : [])];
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

  /** The open ask whose answer this news may be. */
  const askOf = (news: News) => desk.world().asks.find((a) => isOpen(a) && a.sent && news.key === `watch:${a.watch}`);

  /** Whether the run just made said anything to them. */
  let delivered = false;

  /** It takes one news at a time, so that steps of a chain that follow one another run in this same look. */
  async function thinkOnce() {
    for (let n = 0; n < MOST_NEWS * 2; n++) {
      // First what they asked to be called about: it has steps left when the rest waits for tomorrow.
      const news = [...desk.world().news].sort((x, y) => Number(!!y.call) - Number(!!x.call))[0];
      if (!news) return;
      const drop = () => desk.set({ news: desk.world().news.filter((x) => x !== news) });
      const old = deps.now() - news.at > NEWS_MS;
      const chain = news.chain ? current(news.chain) : null;
      // Only a step of a chain, and that chain was stopped or has moved on.
      if (news.chain && !chain && news.key.startsWith('chain:')) {
        drop();
        continue;
      }
      if (old && chain) end(chain, 'It came too late, so the rest did not run.', 'failed');
      // A watch may bring another bot's message: it is read out, and kept as outside text.
      const from = desk.world().watches.find((w) => news.key === `watch:${w.id}`);
      const base = 'trigger' in news ? news.trigger : changed(news.about, news.before, news.after, news.call) + hands.heard(news.after, from ? spoken(slugOf(from.tool)).split(':')[0]! : '');
      const ask = askOf(news);
      const told = ask ? `${base}\n${answerOf(ask.who, ask.question)}` : base;
      const trigger = chain ? `${told}\n${chained(chain.when, chain.steps, chain.next)}` : told;
      const title = chain ? `Step ${chain.next + 1} of ${chain.steps.length}: ${chain.steps[chain.next]}` : ask ? `The answer from ${ask.who}` : news.title;
      // Once the answer is told, nothing more is watched for it.
      const heard = ask ? (said: string) => {
        desk.set(settled(desk.world(), ask.id, { answer: said, at: deps.now() }));
        desk.log(`Answered: ${ask.who}`, `${ask.question}. It stopped watching.`, 'done', ask.thread);
      } : undefined;
      delivered = false;
      const watched = news.key.startsWith('watch:');
      const woke = !old && (await wake(news.thread, trigger, news.about, title, { asked: news.call, watched, chain: chain ?? undefined, heard, ask: news.ask === true }));
      // What they asked for is said even when there is nothing to think about it with.
      const bare = !old && !woke && !chain && watched && news.call !== undefined && !stopped() && !desk.closed();
      // Something a filter of theirs let through is theirs to hear, whatever the model made of it.
      const rang = bare && deliver(news.thread, plainly(news.about), news.call ? 'call' : 'ping', news.call, news.about);
      if (rang) desk.log(news.title, 'Told you without thinking it over: the model could not be run.', 'done', news.thread);
      if (watched) noted(news.key.slice(6), { woke, delivered: delivered || rang });
      // Without a connection the others would not fare better: they wait for the next time.
      if (!old && !woke && !bare) return;
      drop();
      await desk.save();
    }
  }

  let thinking: Promise<void> | null = null;
  const think = () => (thinking ??= thinkOnce().finally(() => (thinking = null)));

  const reaching = () => (desk.world().reach.length ? `How they said to reach them, newest last:\n${desk.world().reach.map((r) => `- ${r}`).join('\n')}` : '');

  const plainly = (about: string) => `Something new for "${about}" (${new Date(deps.now()).toTimeString().slice(0, 5)}).`;

  /** Keeps how a watch's last look went, and says it in the phone's log with nothing of what was read. */
  function noted(id: string, more: Partial<NonNullable<Watch['last']>>) {
    desk.set({ watches: desk.world().watches.map((w) => (w.id === id && w.last ? { ...w, last: { ...w.last, ...more } } : w)) });
    const last = desk.world().watches.find((w) => w.id === id)?.last;
    if (last) console.log(`watch ${id} ok=${last.ok} changed=${last.changed} woke=${last.woke} delivered=${last.delivered}`);
  }

  /** The model and its reading tools, until it has answered or the run is halted. `why`: what a suggested call came with. */
  const loop = async (thread: string, trigger: string, about: string, run: Unattended, night?: boolean, chain?: { id: string; run: number }) => {
    let text = '';
    let done = true;
    // The reason each suggested call came with, for its card.
    const whys = new Map<Json, string>();
    try {
      const sarvam = deps.sarvam();
      if (!sarvam) return { text: '', done: false };
      const me = bot(!!chain);
      const beside = await deps.memory()?.beside({ request: about, history: '', thread, begins: true });
      const talk: Line[] = [
        { role: 'system', content: [system(me), night ? '' : VERDICT, about === AHEAD ? 'For this morning brief, return a ping with the actual short brief in say, including relevant scheduled items. If there is no reliable information, say that briefly.' : '', today(deps.now()), keeping(desk), night ? '' : reaching(), beside?.unreached && UNREACHED, beside?.standing, beside?.recalled].filter(Boolean).join('\n\n') },
        { role: 'user', content: trigger },
      ];
      while (run.takeStep()) {
        const thought = await sarvam.think(me.model, talk, offered(!!chain));
        text = thought.text;
        if (!thought.calls.length) break;
        const calls = thought.calls.map((call) => {
          const slug = call.args?.tool;
          const put = call.name === 'propose' ? proposal(desk.world().tools, call.args) : null;
          // Nothing is put forward with a tool they took away.
          const made = put && !off(desk.world().revoked, ruled(put.slug)) ? put : null;
          if (made) {
            // It is never run here: as something that acts, it ends the run on the person's list.
            const tool = ruled(made.slug);
            (run.read as Set<string>).delete(tool);
            (run.act as Set<string>).add(tool);
            whys.set(made.args as Json, made.why);
            return { call, tool, args: made.args as Json };
          }
          if (call.name !== 'use_app' || !isSlug(slug)) return { call, tool: own(call.name), args: (call.args ?? {}) as Json };
          const tool = ruled(slug);
          // Met for the first time in this run: it is sorted before it is judged. One they took away is not one of its tools.
          if (!run.offers(tool) && !off(desk.world().revoked, tool)) (reads(slug) ? (run.read as Set<string>) : (run.act as Set<string>)).add(tool);
          return { call, tool, args: (call.args?.args ?? {}) as Json };
        });
        const verdicts = run.admit(calls);
        if (run.halted()) break;
        talk.push(thought.turn);
        for (const [i, one] of calls.entries()) {
          talk.push({ role: 'tool', tool_call_id: one.call.id, content: run.halted() ? 'Not done.' : await look(thread, one.tool, one.args, verdicts[i]!, (verdict) => run.halt(verdict, one.tool, one.args), chain) });
        }
        if (run.halted()) break;
      }
    } catch {
      done = false;
    }
    const halted = run.halted();
    return { text, done, why: halted ? whys.get(halted.args) : undefined };
  };
  const nights = ahead(desk, bot, stopped, loop);
  /** How many cards the night left, when this run is the morning look: they rang nothing, so it must say so. */
  const nightCards = (title: string) => {
    const made = desk.world().ahead;
    return title === MORNING && made?.day === clockOf(deps.now()).day ? made.cards : 0;
  };

  /**
   * Runs the model once on something that happened. What it says is delivered; what it wants to do is asked. `false`: it
   * could not, and this waits.
   */
  async function wake(thread: string, trigger: string, about: string, title: string, { asked, watched, chain, heard, ask }: { ask?: boolean; asked?: boolean; watched?: boolean; chain?: Chain; /** Told what it said, when it said something. */ heard?: (said: string) => void } = {}): Promise<boolean> {
    const sarvam = deps.sarvam();
    const me = bot(!!chain);
    if (!sarvam || stopped() || problems(me).length) return false;
    const left = desk.limits((ledger, day) => ledger.reserve(day, Math.min(me.daily_steps + (asked ? ASKED_STEPS : 0), ledger.used(day) + RUN_STEPS)));
    if (!left) return false;
    // Spent until given back, so a run that dies over and over still comes to an end.
    await desk.save();
    const run = policy(me, left, stopped);
    const { text, done, why } = await loop(thread, trigger, about, run, false, chain ? { id: chain.id, run: chain.run } : undefined);
    desk.limits((ledger) => ledger.refund(run.stepsLeft));
    if (desk.closed()) return false;
    if (!done) return false;
    const halt = run.halted();
    const verdict = verdictOf(text);
    let card: Waits | undefined;
    if (halt?.verdict === 'NeedsYou') {
      const said = why ?? (verdict.say || 'It thinks this is the next step.');
      const item = desk.needs(halt.tool, halt.args, thread, chain ? `${title}. ${said}` : said);
      card = { kind: 'yes', item, thread, tool: halt.tool };
      desk.log('Wants to do something', verdict.say || slugOf(halt.tool), 'done', thread);
    } else if (halt?.verdict !== 'Paused') {
      // What they chose for this holds: the model only judges whether there is anything to say.
      const cards = nightCards(title);
      const how: How = title === MORNING && (clockOf(deps.now()).minute < 12 * 60 || cards > 0) ? 'ping' : verdict.how === 'quiet' && !cards ? 'quiet' : cards ? 'ping' : asked === undefined ? verdict.how : asked ? 'call' : 'ping';
      // With nothing to show, it is still said that something came.
      const waiting = cards === 1 ? '1 suggestion waits for your yes.' : `${cards} suggestions wait for your yes.`;
      // A verdict of quiet has no words for them, so these are the app's own.
      let said = how === 'quiet' ? '' : cards && verdict.how === 'quiet' ? waiting : title === MORNING && (!verdict.say || verdict.how === 'quiet') ? morningFallback() : verdict.say || plainly(about);
      if (translates(deps.language()) && how !== 'quiet' && said) said = (await written(sarvam, said, deps.language())).text;
      delivered = deliver(thread, said, how, asked, watched ? about : undefined, undefined, ask);
      const done_ = how === 'quiet' ? 'Kept quiet' : !delivered ? 'Kept for later' : how === 'call' ? 'Called you' : 'Pinged you';
      desk.log(title, verdict.why ? `${done_}: ${verdict.why}` : `${done_}.`, 'done', thread);
      if (how !== 'quiet' && said) heard?.(said);
    }
    const carried = chain && desk.world().reminders.some((r) => r.chain === chain.id && r.run === chain.run);
    // Only a bare NOTHING ends a chain: a step that rightly told them nothing still counts.
    if (chain && halt?.verdict !== 'Paused') stepDone(chain, card, isNothing(text) && !carried);
    await desk.save();
    return halt?.verdict !== 'Paused';
  }

  /** One admitted call. All of them only look, but for a reminder for the person in a chain. */
  async function look(thread: string, tool: string, args: Json, verdict: Verdict, halt: (verdict: Verdict) => void, chain?: { id: string; run: number }): Promise<string> {
    if (verdict !== 'Run' || off(desk.world().revoked, tool)) return 'Error: that is not one of your tools.';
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
      if (!permitted(desk.world(), thread, slugOf(tool))) return 'Error: app access is disabled.';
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
    }).catch((error: unknown) => {
      // A rejected run must not permanently prevent this reminder from retrying.
      arriving.delete(id);
      throw error;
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
    for (const h of waiting) deliver(h.thread, h.text, deps.now() - (h.at ?? 0) > STALE_MS ? 'ping' : (h.how ?? 'ping'), false, h.watched ? '' : undefined, h.at, h.ask === true);
  }

  async function checks() {
    const apps = deps.apps();
    for (const { id, why } of overdue(desk.world().asks, desk.world().waiting.items.map((n) => n.id), deps.now())) {
      const ask = desk.world().asks.find((a) => a.id === id)!;
      desk.set(settled(desk.world(), id, { ended: why }));
      desk.log(`Asked ${ask.who}: no answer`, why, 'failed', ask.thread);
    }
    // With limits that cannot be read, nothing is looked at either.
    if (!apps || stopped() || problems(bot()).length || !desk.limits(() => true)) return;
    const looked = new Set<string>();
    // An answer cannot come before their Send, and its watch is looked at on its own.
    const asks = desk.world().asks.filter(isOpen);
    const unsent = new Set(asks.filter((a) => !a.sent).map((a) => a.watch));
    const keyOf = (w: Watch) => (asks.some((a) => a.watch === w.id) ? w.id : checkKey(w));
    for (const first of desk.world().watches.filter((w) => !unsent.has(w.id))) {
      // One look serves all who watch the same thing the same way.
      const key = keyOf(first);
      if (!permitted(desk.world(), first.thread, slugOf(first.tool)) || looked.has(key) || !isDue(first, deps.now())) continue;
      looked.add(key);
      const all = desk.world().watches.filter((x) => keyOf(x) === key && permitted(desk.world(), x.thread, slugOf(x.tool)));
      const slug = slugOf(first.tool);
      // What turned out to change things is not run. The watch stays, and says why it does nothing.
      const reads_ = desk.world().tools.read.includes(first.tool);
      const ran = reads_ ? await apps.run('look', slug, first.args as Record<string, unknown>).catch(() => null) : null;
      if (ran && !ran.ok && ran.refused) hands.met(slug, false);
      const ok = !!ran?.ok;
      const change = ran?.ok ? newIn(ran.text, first.seen) : null;
      const error = ok ? undefined : !reads_ || (ran && !ran.ok && ran.refused) ? 'That tool does more than read.' : 'The app could not be looked at.';
      if (error && first.error !== error) desk.log(`Cannot watch: ${first.why}`, error, 'failed', first.thread);
      // In one write with what is now taken for seen, so it is not lost if thinking about it fails.
      const looked_ = (x: Watch): Watch => ({
        ...x, checkedAt: deps.now(), state: ok ? 'polling' : 'failing', error,
        fails: ok ? 0 : (x.fails ?? 0) + 1, quiet: change ? 0 : (x.quiet ?? 0) + (ok ? 1 : 0),
        ...(ran?.ok ? { seen: seenIn(ran.text, x.seen), cut: !!full(ran.text, x.args) } : {}),
        ...(change ? { found: [...(x.found ?? []), { at: deps.now(), text: change.after.slice(0, FOUND) }].slice(-MOST_FOUND) } : {}),
        last: { at: deps.now(), ok, changed: !!change, woke: false, delivered: false },
      });
      desk.set({ watches: desk.world().watches.map((x) => (all.includes(x) ? looked_(x) : x)) });
      noted(first.id, {});
      if (!change) continue;
      // Each chain these watches set off is run, once.
      const sets = [...new Set(all.flatMap((x) => (x.chain && desk.world().chains.some((c) => c.id === x.chain) ? [x.chain] : [])))];
      const why = all.map((x) => x.why).join('; ');
      const call = all.find((x) => x.call);
      const ring = call ? true : all.some((x) => x.call === false) ? false : undefined;
      const was = desk.world().news.find((n) => n.key === `watch:${first.id}`);
      // News still waiting keeps what it already had.
      // Cut from the front, so that the newest stays, and each part keeps its own mark.
      const now_ = outside(slug, change.after);
      const after = was && 'after' in was && was.after !== now_ && was.after.length + now_.length < 2 * SHOWN ? `${was.after}\n${now_}` : now_;
      tell({ key: `watch:${first.id}`, at: deps.now(), thread: (call ?? first).thread, about: why, title: why, ...(ring === undefined ? {} : { call: ring }), before: outside(slug, change.before), after, ...(sets[0] ? { chain: { id: sets[0], run: 0 } } : {}) });
      for (const id of sets.slice(1)) tell({ key: `chain:${id}`, at: deps.now(), thread: first.thread, about: why, title: why, trigger: changed(why, outside(slug, change.before), after), chain: { id, run: 0 } });
      await desk.save();
      if (stopped()) return;
    }
  }

  function day() {
    const { day: now, minute } = clockOf(deps.now());
    const world = desk.world();
    if (minute < QUIET_TO || minute >= QUIET_FROM || world.morning >= now || stopped() || !deps.sarvam()) return;
    if (!deps.memory() && !world.watches.length && !world.reminders.length && !world.placed.length) return;
    desk.set({ morning: now });
    tell({ key: 'morning', at: deps.now(), thread: world.current ?? '', trigger: morning(today(deps.now())) + '\n' + outside('dated records', briefRecords()) + nights.told(now), about: AHEAD, title: MORNING });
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

  function morningFallback() {
    const { day } = clockOf(deps.now());
    const dueToday = desk.world().reminders.filter((r) => clockOf(r.at).day === day).slice(0, 4);
    const recorded = desk.world().log.filter((entry) => clockOf(entry.at).day === day - 1 && entry.state === 'done' && entry.title !== LOOKED_BACK).slice(-3);
    const yesterday = recorded.length ? 'Yesterday, recorded: ' + recorded.map((entry) => entry.title).join('; ') + '.' : 'Yesterday: no confirmed activity in my records.';
    const today = dueToday.length ? 'Today’s reminders: ' + dueToday.map((r) => `${stamp(r.at).slice(11)} ${r.text}`).join('; ') + '.' : 'Today: no confirmed plans in my records.';
    return yesterday + ' ' + today;
  }

  /** Dated records for a brief. Reminders are plans, never proof of completion. */
  function briefRecords() {
    const { day } = clockOf(deps.now());
    const world = desk.world();
    const inRange = (at: number) => {
      const d = clockOf(at).day;
      return d >= day - 1 && d <= day;
    };
    return [
      ...world.log.filter((e) => inRange(e.at) && e.title !== LOOKED_BACK).slice(0, 40).map((e) => `${stamp(e.at)} Activity (${e.state}): ${e.title}. ${e.detail}`),
      ...world.threads.flatMap((t) => t.messages).filter((m) => m.from === 'you' && m.text && inRange(m.at)).sort((a, b) => b.at - a.at).slice(0, 20).map((m) => `${stamp(m.at)} You said: ${m.text.slice(0, 500)}`),
      ...world.reminders.filter((r) => clockOf(r.at).day === day).map((r) => `${stamp(r.at)} Scheduled reminder: ${r.text}`),
    ].join('\n');
  }

  let considering = false;
  let consideredAt = 0;
  async function curious() {
    const world = desk.world();
    const last = Math.max(0, ...world.threads.map((t) => t.at));
    const memory = deps.memory();
    const sarvam = deps.sarvam();
    const { minute } = clockOf(deps.now());
    if (considering || consideredAt === last || stopped() || !memory || !sarvam || !last || deps.now() - last < SETTLED_MS || deps.now() - last > 6 * 60 * 60_000 || minute < QUIET_TO || minute >= QUIET_FROM || world.curious.open || world.questions.some((q) => q.kind !== 'connect' && q.kind !== 'place')) return;
    const lines = world.threads.flatMap((t) => t.messages).filter((m) => m.text && !m.streaming).sort((a, b) => a.at - b.at).slice(-16).map((m) => `${m.from}: ${m.text.slice(0, 600)}`).join('\n');
    if (!lines) return;
    const reserved = desk.limits((ledger, day) => ledger.reserve(day, Math.min(bot().daily_steps, ledger.used(day) + 1)));
    if (!reserved) return;
    considering = true;
    let used = false;
    try {
      await desk.save();
      const context = await memory.beside({ request: 'What is already known about this person that bears on their recent conversations? Identify any relevant facts and previous questions.', history: lines.slice(-6000), thread: desk.here(), begins: false });
      if (!context || context.unreached || context.failed || stopped() || desk.closed()) return;
      used = true;
      const activeOwner = world.keptBots.find((b) => b.thread === world.current)?.id ?? 'prime';
      const profile = deps.ownerName?.();
      const saved = (world.botFacts ?? []).filter((f) => f.owner === activeOwner && f.about === 'me').slice(-20).map((f) => f.text);
      const thought = await sarvam.think(bot().model, [
        { role: 'system', content: CURIOSITY },
        { role: 'user', content: outside('recent conversation and memory', [lines, profile && 'Account display name: ' + profile, ...saved, context.standing, context.recalled, JSON.stringify(world.curious.known)].filter(Boolean).join('\n')) },
      ], []);
      consideredAt = last;
      const next = curiosityOf(thought.text);
      const current = desk.world();
      if (!next || stopped() || desk.closed() || current.curious.open || current.questions.some((q) => q.kind !== 'connect' && q.kind !== 'place') || Math.max(0, ...current.threads.map((t) => t.at)) !== last) return;
      const asking = new Curious(current.curious.open, { ...current.curious.known });
      if (!desk.limits((ledger, day, minute) => asking.ask(next.subject, next.question, ledger, day, minute, perDay(bot())))) return;
      const thread = desk.here();
      const { id } = desk.say(thread, next.question);
      desk.set({
        curious: { open: asking.open, known: { ...asking.known } },
        questions: [...desk.world().questions, { kind: 'curious', subject: next.subject, id, thread, at: deps.now(), text: next.question }],
      });
      if (deps.looking() !== thread) deps.notify({ title: 'Superbot', body: next.question, thread });
    } catch {
      // A failed memory or model request supplies no basis for a question.
    } finally {
      if (!used) desk.limits((ledger) => ledger.refund(reserved));
      considering = false;
      await desk.save();
    }
  }

  return {
    arrive,
    crossed,
    /** The bot as it is now, with the person's tools and watches. */
    me: bot,
    async tick() {
      await places();
      reminders();
      held();
      await checks();
      day();
      evening();
      await think();
      const sarvam = deps.sarvam();
      if (sarvam) await nights.night(sarvam).catch(() => {});
      await curious();
    },
    /** Work ended: is there something they should do about it? */
    async ended(id: string) {
      const work = desk.world().works.find((w) => w.id === id);
      const result = desk.thread(work?.thread ?? '')?.messages.find((m) => m.id === work?.message);
      if (!work || !result) return;
      const where = work.on ?? 'your computer';
      desk.log(work.title, work.state === 'done' ? (work.handed ? `Finished what the phone handed on, on ${where}.` : `Finished on ${where}.`) : `It did not work${work.handed ? ` on ${where}, after the phone handed it on` : ''}.`, work.state === 'done' ? 'done' : 'failed', work.thread);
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
    /** They asked for the look back now. What came of it, as Activity shows it. */
    async lookBack(): Promise<'asked' | 'quiet' | 'held' | 'nothing' | 'paused' | 'no-key' | 'failed'> {
      if (stopped()) return 'paused';
      const sarvam = deps.sarvam();
      if (!sarvam) return 'no-key';
      const records = briefRecords();
      let context;
      try {
        context = await deps.memory()?.beside({ request: 'Summarize what is known about yesterday and today, including events, commitments and unfinished work.', history: records.slice(0, 6000), thread: desk.here(), begins: true });
        if (!records && !context?.standing && !context?.recalled) return 'nothing';
        const thought = await sarvam.think(bot().model, [
          { role: 'system', content: [SUMMARY, today(deps.now()), context?.unreached && UNREACHED].filter(Boolean).join('\n') },
          { role: 'user', content: outside('dated records and memory', [records, context?.standing, context?.recalled].filter(Boolean).join('\n')) },
        ], []);
        if (!thought.text.trim() || thought.calls.length) return 'failed';
        if (stopped() || desk.closed()) return 'paused';
        const thread = desk.here();
        desk.say(thread, thought.text.trim(), { outside: 2 });
        desk.set({ review: clockOf(deps.now()).day });
        desk.log(LOOKED_BACK, 'Shared your summary of yesterday and today.', 'done', thread);
        await desk.save();
        return 'asked';
      } catch {
        return 'failed';
      }
    },
  };
}
