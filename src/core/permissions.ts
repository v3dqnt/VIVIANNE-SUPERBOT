import { isSlug, ruled, slugOf, spoken } from './apps';
import type { Desk } from './desk';
import type { World } from './world';

/** Told to the model, and shown on a card, when a tool was taken away. */
export const REVOKED = 'Error: the person took this tool away under Settings, Permissions. Tell them so; it works again once they allow it there. Do not try another tool for the same thing.';
export const TAKEN = 'You took this away under Settings, Permissions. Allow it there first.';

/** By its name, `GMAIL_SEND_EMAIL`. */
export const revoked = (world: World, slug: string) => world.revoked.includes(ruled(slug));

/** Taking an app tool away, and giving it back. `tool` is as the bot's rules name it: `mcp__gmail__GMAIL_SEND_EMAIL`. */
export function permissions(desk: Desk) {
  const known = (tool: string) => tool.startsWith('mcp__') && isSlug(slugOf(tool)) && ruled(slugOf(tool)) === tool;
  return {
    /** Not run, not watched and not met again until it is allowed. What watched it stops now. */
    revoke(tool: string) {
      if (!known(tool)) return;
      const { tools, watches, revoked: was } = desk.world();
      const stopped = watches.filter((w) => w.tool === tool);
      desk.set({
        tools: { read: tools.read.filter((t) => t !== tool), act: tools.act.filter((t) => t !== tool) },
        watches: watches.filter((w) => w.tool !== tool),
        revoked: was.includes(tool) ? was : [...was, tool],
      });
      const name = spoken(slugOf(tool));
      for (const w of stopped) desk.log(`Stopped: ${w.why}`, `You took away ${name}.`, 'done', w.thread);
      desk.log(name, 'You took this away.', 'done');
    },
    /** It may be used again. It is sorted again the next time it is met. */
    allow(tool: string) {
      const { revoked: was } = desk.world();
      if (!was.includes(tool)) return;
      desk.set({ revoked: was.filter((t) => t !== tool) });
      desk.log(spoken(slugOf(tool)), 'You allowed this again.', 'done');
    },
  };
}
