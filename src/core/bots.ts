import type { Json } from '../bot/rust';
import { checkKey } from '../bot/watch';
import { type Dna, dnaText, fork, toDna } from '../logic/dna';
import { isSlug, leads, reads, ruled, slugOf } from './apps';
import type { Desk } from './desk';
import { MOST_WATCHES } from './hands';
import type { Bot } from '../bot/bot';

const MOST_KEPT = 20;

/** Sharing the bot as a file, and taking one in. Nothing here runs before the person pressed a button for it. */
export function bots(desk: Desk, me: () => Bot) {
  const { deps } = desk;

  /** This bot, as a file to pass on. */
  const mine = (): Dna => toDna(me(), desk.world().watches);

  /**
   * What the person chose of a shared bot. `keep`: a copy under `name`. `watch`: its checks run here too, but only those
   * that read by their name, are not known to change things, and name no web address, since the file is outside text.
   */
  function take(dna: Dna, name: string, { keep, watch }: { keep: boolean; watch: boolean }) {
    const copy = fork(dna, name);
    const left: string[] = [];
    let watching = 0;
    if (keep) desk.set({ bots: [...desk.world().bots.filter((b) => b.name !== copy.name), { name: copy.name, at: deps.now(), dna: dnaText(copy) }].slice(-MOST_KEPT) });
    if (watch) {
      for (const c of copy.checks) {
        const { watches, tools } = desk.world();
        const slug = slugOf(c.tool);
        if (watches.some((w) => checkKey(w) === checkKey(c))) continue;
        if (!isSlug(slug) || ruled(slug) !== c.tool || !reads(slug) || tools.act.includes(c.tool) || leads(c.args)) {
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

  function forget(name: string) {
    desk.set({ bots: desk.world().bots.filter((b) => b.name !== name) });
  }

  return { mine, take, forget };
}
