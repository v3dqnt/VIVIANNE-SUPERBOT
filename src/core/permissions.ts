import { appOf as provider } from '../logic/cards/kinds';
import { isOpen } from '../logic/asks';
import { appName } from '../logic/cards/names';
import { appOf, isApp, off, whole } from '../logic/permissions';
import { isSlug, ruled, slugOf, spoken } from './apps';
import type { Desk } from './desk';
import type { Watch, World } from './world';

/** Told to the model, and shown on a card, when a tool was taken away. */
export const REVOKED = 'Error: the person took this tool away under Settings, App permissions. Tell them so; it works again once they allow it there. Do not try another tool for the same thing.';
export const TAKEN = 'You took this away under Settings, App permissions. Allow it there first.';
/** As many watches as it keeps at all. */
const MOST_WATCHES = 20;

/** By its name, `GMAIL_SEND_EMAIL`. */
export function permitted(world: World, thread: string | undefined, slug: string) {
  if (thread && world.retiredThreads?.includes(thread)) return false;
  const bot = world.keptBots.find((b) => b.thread && b.thread === thread);
  return !revoked(world, slug) && (!bot || bot.apps?.includes(provider(slug)) === true);
}

export const revoked = (world: World, slug: string) => off(world.revoked, ruled(slug));

/** What was taken away, for the model, so that it does not try and can say why. */
export function takenAway(world: World): string {
  const names = world.revoked.map((t) => (t.endsWith('__*') ? `${appName(appOf(t))} (all of it)` : spoken(slugOf(t))));
  return names.length ? `- taken away by them, under Settings, App permissions; only they can allow it again there: ${names.join(', ')}` : '';
}

/** Taking an app tool or a whole app away, and giving it back. `tool` is as the bot's rules name it: `mcp__gmail__GMAIL_SEND_EMAIL`. */
export function permissions(desk: Desk) {
  const known = (tool: string) => tool.startsWith('mcp__') && isSlug(slugOf(tool)) && ruled(slugOf(tool)) === tool;

  /** What watched with what is off now stops, and is kept to be offered again once it is allowed. */
  function park(because: string) {
    const { watches, parked, revoked: now } = desk.world();
    const stopped = watches.filter((w) => off(now, w.tool));
    if (!stopped.length) return [];
    desk.set({ watches: watches.filter((w) => !stopped.includes(w)), parked: [...parked.filter((p) => !stopped.some((s) => s.id === p.id)), ...stopped] });
    for (const w of stopped) desk.log(`Stopped: ${w.why}`, `You took away ${because}.`, 'done', w.thread);
    return stopped;
  }

  function take(entry: string, name: string): Watch[] {
    const { revoked: was } = desk.world();
    if (!was.includes(entry)) desk.set({ revoked: [...was, entry] });
    const stopped = park(name);
    desk.log(name, 'You took this away.', 'done');
    return stopped;
  }

  function give(entry: string, name: string): boolean {
    const { revoked: was } = desk.world();
    if (!was.includes(entry)) return false;
    // It is still sorted as it was when it was met: what only reads runs by itself again, the rest asks as before.
    desk.set({ revoked: was.filter((t) => t !== entry) });
    desk.log(name, 'You allowed this again.', 'done');
    return true;
  }

  return {
    /** Not run, not watched and not met again until it is allowed. What watched it stops now, and is offered back later. */
    revoke: (tool: string): Watch[] => (known(tool) ? take(tool, spoken(slugOf(tool))) : []),
    /** Every tool of one app, also those it has not met yet. */
    revokeApp: (app: string): Watch[] => (isApp(app) ? take(whole(app), `${appName(app)}, all of it`) : []),
    allow: (tool: string) => give(tool, spoken(slugOf(tool))),
    allowApp: (app: string) => isApp(app) && give(whole(app), `${appName(app)}, all of it`),
    /** Watches stopped by taking something away, whose tool may be used again: to be started again, or let go. */
    // One that waited for an answer that is in, or given up on, is not offered.
    offered: (): Watch[] => desk.world().parked.filter((w) => !off(desk.world().revoked, w.tool) && !desk.world().asks.some((a) => a.watch === w.id && !isOpen(a))),
    /** Starts one of those again, as it was. */
    watchAgain(id: string): boolean {
      const { parked, watches, revoked: now } = desk.world();
      const w = parked.find((p) => p.id === id);
      if (!w || off(now, w.tool) || watches.length >= MOST_WATCHES) return false;
      desk.set({ parked: parked.filter((p) => p !== w), watches: [...watches, w] });
      desk.log(`Watching again: ${w.why}`, 'You started it again.', 'done', w.thread);
      return true;
    },
    letGo: (id: string) => desk.set({ parked: desk.world().parked.filter((p) => p.id !== id) }),
  };
}
