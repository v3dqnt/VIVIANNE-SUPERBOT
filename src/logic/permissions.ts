import { grave, slugOf, spoken } from '../core/apps';
import { tells } from './cards/drafts';
import { appName } from './cards/names';

/**
 * The app tools it has met, by app, as the Permissions screen lists them. `reads`: runs by itself. `asks`: always waits
 * for a yes. `acts`: waits for a yes when it works by itself, and in a chat too unless Act by itself is on. `off`: taken away.
 */
export type May = 'reads' | 'asks' | 'acts' | 'off';
export type Permission = { tool: string; name: string; may: May };
/** `key`: the app's short name, `gmail`. `off`: all of it was taken away, also tools it has not met yet. */
export type Group = { app: string; key: string; off: boolean; tools: Permission[] };

export const SAID: Record<May, string> = {
  reads: 'Runs by itself',
  asks: 'Asks first',
  acts: 'Asks first, except in a chat while Act by itself is on',
  off: 'Taken away',
};

/** `mcp__gmail__GMAIL_SEND_EMAIL` is Gmail's. */
export const appOf = (tool: string) => tool.split('__')[1] ?? '';
/** How a whole app is kept when it was taken away: every tool of it, also those not met yet. */
export const whole = (app: string) => `mcp__${app}__*`;
export const isWhole = (entry: string) => entry.endsWith('__*');
/** A short app name as the bot's rules spell it: letters and digits. */
export const isApp = (app: unknown): app is string => typeof app === 'string' && /^[a-z0-9]{2,40}$/.test(app);

/** Taken away by itself, or with all of its app. */
export const off = (revoked: string[], tool: string) => revoked.includes(tool) || revoked.includes(whole(appOf(tool)));

/** The tool's own name, after its app's: "Send email". */
function nameOf(tool: string): string {
  const [, name = ''] = spoken(slugOf(tool)).split(': ');
  return name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : appName(appOf(tool));
}

export function grouped(tools: { read: string[]; act: string[] }, revoked: string[], auto: boolean): Group[] {
  const all: Permission[] = [
    ...tools.read.map((tool): Permission => ({ tool, name: '', may: 'reads' })),
    ...tools.act.map((tool): Permission => {
      const slug = slugOf(tool);
      return { tool, name: '', may: auto && !grave(slug) && !tells(slug) ? 'acts' : 'asks' };
    }),
    ...revoked.filter((t) => !isWhole(t)).map((tool): Permission => ({ tool, name: '', may: 'off' })),
  ];
  const groups = new Map<string, Map<string, Permission>>();
  for (const key of revoked.filter(isWhole).map(appOf)) groups.set(key, new Map());
  for (const one of all) {
    const key = appOf(one.tool);
    const list = groups.get(key) ?? new Map<string, Permission>();
    // Taken away wins over what it was before.
    if (!list.has(one.tool) || one.may === 'off') list.set(one.tool, { ...one, name: nameOf(one.tool) });
    groups.set(key, list);
  }
  return [...groups.entries()]
    .map(([key, list]) => ({ app: appName(key), key, off: revoked.includes(whole(key)), tools: [...list.values()].sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => a.app.localeCompare(b.app));
}
