import { outside } from '../bot/prompt';
import type { Json } from '../bot/rust';
import { SOONEST_MINUTES } from '../bot/watch';
import type { FileToSend, Outside } from '../client/types';
import { grave, isSlug, leads, outward, reads, ruled, spoken, WORK } from './apps';
import type { Desk } from './desk';
import { findWork, workThread } from './finds';
import type { Heard } from './memory';
import type { Works } from './works';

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
};
export type Done = { text: string; /** What the person sees it did. */ step: string; failed?: boolean };

/** The step of a turn in which something was forgotten. */
export const FORGOT = 'Forgot something';
const MOST_WATCHES = 20;
const NO_APPS = 'No apps are connected: the person has to sign in under Settings first.';
const NO_WEB = 'Searching the web goes through the account, and nobody is signed in. They can sign in under Settings.';
const NO_MEMORY = 'Memory is in the account, and nobody is signed in. They can sign in under Settings.';
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const fields = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** What the tools do in a turn the person started. */
export function hands(desk: Desk, works: Works) {
  const { deps } = desk;

  /** Kept sorted, so that a check may use it and a run unasked knows which only read. */
  function met(slug: string, onlyReads: boolean) {
    const tool = ruled(slug);
    const { read, act } = desk.world().tools;
    if ((onlyReads ? read : act).includes(tool)) return;
    desk.set({ tools: onlyReads ? { read: [...read, tool], act: act.filter((t) => t !== tool) } : { read: read.filter((t) => t !== tool), act: [...act, tool] } });
  }

  async function runApp(turn: Turn, slug: string, args: Record<string, unknown>): Promise<Done> {
    const apps = deps.apps();
    if (!apps) return { text: NO_APPS, step: 'Apps are not set up', failed: true };
    const wait = (): Done => {
      desk.needs(ruled(slug), args as Json, turn.thread, `It wants to do this in ${spoken(slug).split(':')[0]}.`);
      return { text: 'Not done yet: this one waits for the person to say yes, on a card right here in the conversation. Tell them so, and what it is.', step: `${spoken(slug)} waits for your yes` };
    };
    let only = reads(slug) && !desk.world().tools.act.includes(ruled(slug));
    if (!only && (grave(slug) || !deps.auto() || (turn.outside && outward(slug, args)))) return wait();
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
    return { text: outside(slug, ran.text), step: spoken(slug), failed: !ran.ok };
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
    desk.set({ reminders: [...desk.world().reminders, { id, thread: turn.thread, at, text: what, ...(args.call === true ? { call: true } : {}), ...(args.find_out === true ? { first: true } : {}) }].sort((a, b) => a.at - b.at) });
    deps.schedule(desk.world().reminders);
    return { text: `Set (id ${id}).`, step: `Reminder: ${what}` };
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

  function stop(id: string): Done {
    const { reminders, watches } = desk.world();
    const found = [...reminders.map((r) => ({ id: r.id, what: r.text })), ...watches.map((w) => ({ id: w.id, what: w.why }))].find((x) => x.id === id);
    if (!found) return { text: 'Error: nothing has that id.', step: 'Stop', failed: true };
    desk.set({ reminders: reminders.filter((r) => r.id !== id), watches: watches.filter((w) => w.id !== id) });
    deps.schedule(desk.world().reminders);
    return { text: 'Stopped.', step: `Stopped: ${found.what}` };
  }

  async function connect(turn: Turn, app: string): Promise<Done> {
    const apps = deps.apps();
    if (!apps) return { text: NO_APPS, step: 'Apps are not set up', failed: true };
    const url = await apps.link(app);
    const { questions } = desk.world();
    const id = deps.uuid();
    desk.set({ questions: [...questions.filter((q) => q.kind !== 'connect' || q.app !== app), { kind: 'connect', id, thread: turn.thread, at: deps.now(), text: `Connect ${app}`, app, url }] });
    return { text: 'A Connect button is right here in the conversation. Tell them to press it; go on once it is connected.', step: `Connect ${app}` };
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

  return { use, runApp, met };
}
export type Hands = ReturnType<typeof hands>;
