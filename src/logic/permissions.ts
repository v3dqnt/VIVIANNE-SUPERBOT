import { grave, slugOf, spoken } from '../core/apps';
import { tells } from './cards/drafts';

/**
 * The app tools it has met, by app, as the Permissions screen lists them. `reads`: runs by itself. `asks`: always waits
 * for a yes. `acts`: waits for a yes when it works by itself, and in a chat too unless Act by itself is on. `off`: taken away.
 */
export type May = 'reads' | 'asks' | 'acts' | 'off';
export type Permission = { tool: string; name: string; may: May };
export type Group = { app: string; tools: Permission[] };

export const SAID: Record<May, string> = {
  reads: 'Runs by itself',
  asks: 'Asks first',
  acts: 'Asks first, except in a chat while Act by itself is on',
  off: 'Taken away',
};

/** `spoken` gives "Gmail: send email": the app, then the tool. */
function parts(tool: string): [app: string, name: string] {
  const [app = '', name = ''] = spoken(slugOf(tool)).split(': ');
  return [app, name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : app];
}

export function grouped(tools: { read: string[]; act: string[] }, revoked: string[], auto: boolean): Group[] {
  const all: Permission[] = [
    ...tools.read.map((tool): Permission => ({ tool, name: '', may: 'reads' })),
    ...tools.act.map((tool): Permission => {
      const slug = slugOf(tool);
      return { tool, name: '', may: auto && !grave(slug) && !tells(slug) ? 'acts' : 'asks' };
    }),
    ...revoked.map((tool): Permission => ({ tool, name: '', may: 'off' })),
  ];
  const seen = new Set<string>();
  const groups = new Map<string, Permission[]>();
  for (const one of all) {
    // Taken away wins over what it was before.
    if (seen.has(one.tool) && one.may !== 'off') continue;
    seen.add(one.tool);
    const [app, name] = parts(one.tool);
    const list = (groups.get(app) ?? []).filter((p) => p.tool !== one.tool);
    groups.set(app, [...list, { ...one, name }]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([app, list]) => ({ app, tools: [...list].sort((a, b) => a.name.localeCompare(b.name)) }));
}
