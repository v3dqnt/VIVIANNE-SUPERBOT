import type { Json } from '../bot/rust';
import { checkKey } from '../bot/watch';
import { type Dna, dnaText, fork, parseDna, toDna } from '../logic/dna';
import { codeOf, nameOf } from '../logic/language';
import { isSlug, leads, reads, ruled, slugOf } from './apps';
import type { Desk } from './desk';
import { MOST_WATCHES } from './hands';
import { revoked } from './permissions';
import { PERSONA } from './words';
import { DEFAULT, type Bot } from '../bot/bot';
import { BRAIN } from './sarvam';

const MOST_KEPT = 20;
/** Sarvam's own chat models, the only ones it thinks with. */
const SARVAM_MODEL = /^sarvam-[a-z0-9.-]{1,40}$/i;

/** What came of choosing a kept bot. `model` and `language` are what changed; `kept` says what stayed theirs, and why. */
export type Worn = { ok: true; name: string; model: string | null; language: string | null; kept: string[] } | { ok: false; why: string };

/** Sharing the bot as a file, taking one in, and speaking as one that was kept. Nothing here runs before the person asked for it. */
export function bots(desk: Desk, me: () => Bot) {
  const { deps } = desk;
  // The root is implicit. Parent ids are local and never imported from DNA.
  if (desk.world().keptBots.some((b) => !b.id)) {
    desk.set({ keptBots: desk.world().keptBots.map((b) => b.id ? b : { ...b, id: deps.uuid() }) });
  }
  const actor = () => desk.world().keptBots.find((b) => b.thread && b.thread === desk.world().current);
  function mayEdit(id: string) {
    const author = actor();
    if (id === 'prime') return !author;
    const target = desk.world().keptBots.find((b) => b.id === id);
    return !!target && (!author || author.id === id || (!!author.id && author.id === target.mother));
  }

  function propose(thread: string, name: string, instructions: string) {
    if (!thread || thread !== desk.world().current || !instructions.trim() || instructions.length > 2000) return false;
    const author = actor()?.id ?? 'prime';
    const id = !name || name === 'self' ? author : /^(prime|superbot)$/i.test(name) ? 'prime'
      : desk.world().keptBots.find((b) => b.name.toLowerCase() === name.toLowerCase())?.id;
    if (!id || !mayEdit(id)) return false;
    const drafts = desk.world().promptDrafts ?? [];
    if (drafts.some((d) => d.thread === thread)) return false;
    desk.set({ promptDrafts: [...drafts, { thread, actor: author, target: id, instructions: instructions.trim() }] });
    return true;
  }

  function dismissDraft(thread: string) {
    desk.set({ promptDrafts: desk.world().promptDrafts?.filter((d) => d.thread !== thread) });
  }

  function mayForget(name: string) {
    const target = desk.world().keptBots.find((b) => b.name === name);
    const parent = actor();
    return !!target && (!parent || (!!parent.id && target.mother === parent.id));
  }
  function chat(name: string) {
    const target = desk.world().keptBots.find((b) => b.name === name);
    if (!target || !kept(name)) throw new Error('This bot is unavailable.');
    if (target.thread && (desk.thread(target.thread) || desk.world().listed.some((l) => l.id === target.thread))) return target.thread;
    const thread = deps.uuid();
    desk.put({ id: thread, title: name, at: deps.now(), rev: 0, messages: [] });
    desk.set({ keptBots: desk.world().keptBots.map((b) => b === target ? { ...b, thread } : b) });
    return thread;
  }

  /** A kept bot, read again: it was outside text when it came, and is held to the same rules each time. */
  function kept(name: string): Dna | null {
    const found = desk.world().keptBots.find((b) => b.name === name);
    const read = found ? parseDna(found.dna) : null;
    return read?.ok ? read.dna : null;
  }

  /** This bot, as a file to pass on: under the name and words of the kept bot it speaks as, never with the words added for it. */
  function mine(): Dna {
    const { wearing, watches } = desk.world();
    const theirs = wearing ? kept(wearing.name) : null;
    return { ...toDna(me(), watches), name: theirs?.name ?? 'Superbot', persona: theirs?.persona ?? (desk.world().primeInstructions || PERSONA), language: nameOf(deps.language()) };
  }

  /** Create a local persona using the current model and reply language. Permissions and watches stay with the account. */
  function create(name: string, instructions: string): { ok: true; name: string } | { ok: false; why: string } {
    const title = name.trim();
    const persona = instructions.trim();
    if (!persona) return { ok: false, why: 'Describe what this bot should do.' };
    const keptBots = desk.world().keptBots;
    if (/^(superbot|prime)$/i.test(title) || keptBots.some((bot) => bot.name.toLowerCase() === title.toLowerCase())) {
      return { ok: false, why: 'Choose a name you do not already use.' };
    }
    if (keptBots.length >= MOST_KEPT) return { ok: false, why: 'You can keep up to 20 bots. Remove one before adding another.' };
    const candidate = toDna({ ...DEFAULT, name: title, persona, model: deps.brain() || BRAIN, language: nameOf(deps.language()) });
    const read = parseDna(dnaText(candidate));
    if (!read.ok) return { ok: false, why: read.why.join('. ') };
    desk.set({ keptBots: [...keptBots, { id: deps.uuid(), mother: actor()?.id, name: title, at: deps.now(), dna: dnaText(read.dna) }] });
    desk.log(`Created ${title}`, 'Saved to Kept bots.');
    return { ok: true, name: title };
  }

  /**
   * What the person chose of a shared bot. `keep`: a copy under `name`. `watch`: its checks run here too, but only those
   * that read by their name, are not known to change things, and name no web address, since the file is outside text.
   */
  function take(dna: Dna, name: string, { keep, watch }: { keep: boolean; watch: boolean }) {
    const copy = fork(dna, name);
    const left: string[] = [];
    let watching = 0;
    if (keep) {
      const bots = desk.world().keptBots;
      const prior = bots.find((b) => b.name.toLowerCase() === copy.name.toLowerCase());
      if (prior && prior.dna !== dnaText(copy)) throw new Error('Choose a different name. That bot already exists.');
      if (/^(superbot|prime)$/i.test(copy.name)) throw new Error('Choose a name other than Prime or Superbot.');
      if (!prior && bots.length >= MOST_KEPT) throw new Error('Your bot list is full. Remove a bot first.');
      if (!prior) desk.set({ keptBots: [...bots, { id: deps.uuid(), mother: actor()?.id, name: copy.name, at: deps.now(), dna: dnaText(copy) }] });
    }
    if (watch) {
      for (const c of copy.checks) {
        const { watches, tools } = desk.world();
        const slug = slugOf(c.tool);
        if (watches.some((w) => checkKey(w) === checkKey(c))) continue;
        if (!isSlug(slug) || ruled(slug) !== c.tool || !reads(slug) || tools.act.includes(c.tool) || revoked(desk.world(), slug) || leads(c.args)) {
          left.push(c.why);
          continue;
        }
        if (watches.length >= MOST_WATCHES) {
          left.push(c.why);
          continue;
        }
        const watch = { id: deps.uuid().slice(0, 8), why: c.why, thread: desk.world().current ?? '', tool: c.tool, args: c.args as Json, every_minutes: c.every_minutes };
        // It reads by its name. A look the app refuses moves it to the tools that act, and the watch stops.
        desk.set({ watches: [...watches, watch], tools: tools.read.includes(c.tool) ? tools : { ...tools, read: [...tools.read, c.tool] } });
        watching += 1;
      }
    }
    desk.log(`Took in ${copy.name}`, [keep && 'Kept a copy.', watch && `${watching} watches added.`, left.length && `${left.length} left out.`].filter(Boolean).join(' ') || 'Nothing changed.');
    return { name: copy.name, watching, left };
  }

  /**
   * Speak as a kept bot: its name and words go beside its own, and its model and language become the ones it uses. What
   * it had before is kept, to go back to. Its tools, limits and watches are not taken: those stay what the person gave.
   */
  function wear(name: string): Worn {
    const found = desk.world().keptBots.find((b) => b.name.toLowerCase() === name.trim().toLowerCase());
    if (!found) {
      const names = desk.world().keptBots.map((b) => b.name);
      return { ok: false, why: names.length ? `No kept bot is called ${name}. Kept: ${names.join(', ')}.` : 'No bots are kept. Open Inbox and tap + to create or import one.' };
    }
    const dna = kept(found.name);
    if (!dna) return { ok: false, why: `${found.name} could not be read again, so it was not used. Forget it and import it again.` };
    const before = desk.world().wearing?.before ?? { model: deps.brain(), language: deps.language() };
    const stayed: string[] = [];
    let model: string | null = null;
    let language: string | null = null;
    if (dna.model && dna.model !== deps.brain()) {
      if (!SARVAM_MODEL.test(dna.model)) stayed.push(`its model, ${dna.model}, is not one of Sarvam's`);
      else if (!deps.choose) stayed.push('the model cannot be changed here');
      else model = dna.model;
    }
    const code = dna.language ? codeOf(dna.language) : '';
    if (dna.language && !code) stayed.push(`its language, ${dna.language}, is not one it speaks`);
    else if (code && code !== deps.language()) {
      if (!deps.choose) stayed.push('the language cannot be changed here');
      else language = code;
    }
    if (model || language !== null) deps.choose?.({ ...(model ? { brain: model } : {}), ...(language !== null ? { language } : {}) });
    desk.set({ wearing: { name: found.name, persona: dna.persona, at: deps.now(), before } });
    const changed = [model && `Model: ${model}.`, language !== null && `Language: ${nameOf(language)}.`, stayed.length && `Kept yours, since ${stayed.join(', and ')}.`];
    desk.log(`Speaks as ${found.name}`, changed.filter(Boolean).join(' ') || 'The same model and language as before.');
    return { ok: true, name: found.name, model, language, kept: stayed };
  }

  /** Back to itself, with the model and language it had before it spoke as a kept bot. */
  function unwear(): boolean {
    const { wearing } = desk.world();
    if (!wearing) return false;
    const { model, language } = wearing.before;
    const brain = model && model !== deps.brain() ? model : null;
    const tongue = language !== deps.language() ? language : null;
    if (brain || tongue !== null) deps.choose?.({ ...(brain ? { brain } : {}), ...(tongue !== null ? { language: tongue } : {}) });
    desk.set({ wearing: null });
    desk.log(`Back to Superbot from ${wearing.name}`, `Model: ${model || deps.brain()}. Language: ${nameOf(language) || 'Automatic'}.`);
    return true;
  }

  /** A kept bot under another name. `false`: no such bot, or the name is taken or cannot be a name. */
  function rename(name: string, to: string): boolean {
    const found = kept(name);
    const id = desk.world().keptBots.find((b) => b.name === name)?.id;
    if (!found || !id || !mayEdit(id)) return false;
    const renamed = fork(found, to);
    if (/^(prime|superbot)$/i.test(to.trim()) || !to.trim() || renamed.name !== to.trim() || desk.world().keptBots.some((b) => b.name.toLowerCase() === renamed.name.toLowerCase() && b.name !== name)) return false;
    desk.set({ keptBots: desk.world().keptBots.map((b) => (b.name === name ? { ...b, name: renamed.name, dna: dnaText(renamed) } : b)) });
    const { wearing } = desk.world();
    if (wearing?.name === name) desk.set({ wearing: { ...wearing, name: renamed.name } });
    return true;
  }

  /** Forgets a kept bot. If it speaks as that one, it goes back to itself first. */
  function forget(name: string) {
    if (!mayForget(name)) return false;
    if (desk.world().wearing?.name === name) unwear();
    const deleted = desk.world().keptBots.find((b) => b.name === name);
    desk.set({
      keptBots: desk.world().keptBots.filter((b) => b.name !== name),
      retiredThreads: deleted?.thread ? [...(desk.world().retiredThreads ?? []), deleted.thread] : desk.world().retiredThreads,
      management: undefined,
      botFacts: desk.world().botFacts?.filter((f) => f.owner !== deleted?.id),
      promptDrafts: desk.world().promptDrafts?.filter((d) => d.actor !== deleted?.id && d.target !== deleted?.id),
    });
    return true;
  }

  function update(id: string, instructions: string, style: import('./world').BotStyle = {}) {
    const profile = { hue: style.hue, place: style.place, behavior: style.behavior, voice: style.voice };
    const persona = instructions.trim();
    if (!mayEdit(id) || persona.length > 2000) return false;
    if (id === 'prime') {
      desk.set({ primeInstructions: persona, ...(style.hue ? { primeStyle: profile } : {}) });
      return true;
    }
    const target = desk.world().keptBots.find((b) => b.id === id);
    const dna = target && kept(target.name);
    if (!target || !dna || !persona) return false;
    const next = dnaText({ ...dna, persona });
    if (!parseDna(next).ok) return false;
    desk.set({ keptBots: desk.world().keptBots.map((b) => b.id === id ? { ...b, ...(style.hue ? profile : {}), dna: next } : b) });
    const wearing = desk.world().wearing;
    if (wearing?.name === target.name) desk.set({ wearing: { ...wearing, persona } });
    return true;
  }

  function grant(id: string, app: string, allow: boolean) {
    if (actor() || desk.world().wearing || !/^[a-z0-9_]+$/.test(app)) return false;
    const target = desk.world().keptBots.find((b) => b.id === id);
    if (!target) return false;
    const apps = new Set(target.apps);
    if (allow) apps.add(app);
    else apps.delete(app);
    desk.set({ keptBots: desk.world().keptBots.map((b) => b === target ? { ...b, apps: [...apps] } : b) });
    return true;
  }

  // Only the local UI can accept a proposal, never the model or an imported file.
  function manage(thread: string, action: string, name: string, value: string) {
    const world = desk.world();
    if (thread !== world.current || world.wearing || world.management || !name || name.length > 64 || value.length > 2000) return false;
    const author = actor()?.id ?? 'prime';
    const bot = world.keptBots.find((b) => b.name.toLowerCase() === name.toLowerCase());
    if (action === 'create') {
      if (bot || !value.trim()) return false;
    } else {
      if (!bot?.id || !mayForget(bot.name)) return false;
      if (!['rename', 'retire', 'grant', 'revoke'].includes(action)) return false;
      if (['grant', 'revoke'].includes(action) && (author !== 'prime' || !/^[a-z0-9_]+$/.test(value))) return false;
    }
    desk.set({ management: { actor: author, thread, action, target: bot?.id ?? '', name: bot?.name ?? name, value } });
    return true;
  }

  function decide(accept: boolean) {
    const draft = desk.world().management;
    if (!draft || draft.thread !== desk.world().current) return false;
    desk.set({ management: undefined });
    if (!accept) return true;
    if (draft.actor !== (actor()?.id ?? 'prime') || desk.world().wearing) return false;
    const { name, action, target, value } = draft;
    if (action === 'create') return create(name, value).ok;
    if (!desk.world().keptBots.some((b) => b.id === target && b.name === name) || !mayForget(name)) return false;
    if (action === 'retire') return forget(name);
    if (action === 'rename') return rename(name, value);
    return grant(target, value, action === 'grant');
  }

  return { manage, decide, grant, propose, dismissDraft, mayEdit, update, chat, mayForget, mine, create, take, kept, wear, unwear, rename, forget };
}
export type Bots = ReturnType<typeof bots>;
