import { type Envelope, type Intent, INTENTS, type Seal } from './envelope';

/** One message in a talk between bots: theirs, or one of ours that was sent. */
export type Line = { id: string; at: number; from: 'them' | 'us'; intent: Intent; about: string; body: string; reply_to?: string; seal: Seal | 'changed' };
/** A bot met so far, kept from what it sent and what was sent to it: who it is, how to reach it, and what was said. */
export type Pal = {
  id: string;
  /** Its name as it signs, and whose it is. Before it has written, only whose. */
  bot: string;
  owner?: string;
  /** The key it signed with first. A later one that differs is shown as such. */
  key?: string;
  /** The app it was last reached through or wrote from, the address there, and the tool that sent to it. */
  via?: { app: string; to?: string; tool?: string };
  at: number;
  talk: Line[];
};

export const MOST_PALS = 50;
const MOST_TALK = 30;
const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** What to call it: Pal, Rahul's bot. */
export const palName = (p: Pal) => (p.bot && p.owner ? `${p.bot}, ${p.owner}'s bot` : p.bot || `${p.owner}'s bot`);

/** Who an envelope is, among the bots met: by its key when signed, else by its name, else by the envelope it answers. */
function find(pals: Pal[], e: Envelope, from: Line['from'], seal: Seal): Pal | undefined {
  if (from === 'us') return pals.find((p) => same(p.owner, e.to) || same(p.bot, e.to));
  return (
    (seal === 'signed' ? pals.find((p) => p.key === e.seal!.key) : undefined) ??
    pals.find((p) => same(p.bot, e.from.bot) && (same(p.owner, e.from.owner) || !p.owner || !e.from.owner)) ??
    (e.reply_to ? pals.find((p) => p.talk.some((l) => l.from === 'us' && l.id === e.reply_to)) : undefined) ??
    pals.find((p) => !p.bot && same(p.owner, e.from.owner))
  );
}

/**
 * Kept in the directory: an envelope that came, or one of ours that was sent. Once each. The seal is what it showed,
 * `changed` when a bot that signed before signs with another key.
 */
export function meet(pals: Pal[], e: Envelope, from: Line['from'], seal: Seal, at: number, via?: Pal['via']): { pals: Pal[]; pal: Pal; line: Line } {
  const had = find(pals, e, from, seal);
  const changed = from === 'them' && seal === 'signed' && !!had?.key && had.key !== e.seal!.key;
  const line: Line = { id: e.id, at, from, intent: e.intent, about: e.about, body: e.body, ...(e.reply_to ? { reply_to: e.reply_to } : {}), seal: changed ? 'changed' : seal };
  const base: Pal = had ?? { id: e.id, bot: from === 'them' ? e.from.bot : '', ...(from === 'them' ? (e.from.owner ? { owner: e.from.owner } : {}) : e.to ? { owner: e.to } : {}), at, talk: [] };
  const known = base.talk.find((l) => l.id === e.id);
  const pal: Pal = {
    ...base,
    ...(from === 'them' && !base.bot ? { bot: e.from.bot } : {}),
    ...(from === 'them' && !base.owner && e.from.owner ? { owner: e.from.owner } : {}),
    ...(from === 'them' && seal === 'signed' && !base.key ? { key: e.seal!.key } : {}),
    ...(via ? { via: { ...base.via, ...via } } : {}),
    at: known ? base.at : at,
    talk: known ? base.talk : [...base.talk, line].slice(-MOST_TALK),
  };
  const rest = pals.filter((p) => p !== had);
  return { pals: [...rest, pal].sort((a, b) => b.at - a.at).slice(0, MOST_PALS), pal, line: known ?? line };
}

/** What was kept, read back safely. */
export function palList(value: unknown): Pal[] {
  if (!Array.isArray(value)) return [];
  const str = (v: unknown, most = 2000) => (typeof v === 'string' ? v.slice(0, most) : '');
  const SEALS = ['signed', 'unsigned', 'broken', 'changed'];
  return value
    .flatMap((x): Pal[] => {
      const p = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      if (!str(p.id) || typeof p.at !== 'number' || !Array.isArray(p.talk) || !(str(p.bot) || str(p.owner))) return [];
      const talk = p.talk.flatMap((y): Line[] => {
        const l = (y && typeof y === 'object' ? y : {}) as Record<string, unknown>;
        const intent = INTENTS.find((i) => i === l.intent);
        if (!str(l.id) || typeof l.at !== 'number' || (l.from !== 'them' && l.from !== 'us') || !intent || !SEALS.includes(l.seal as string)) return [];
        return [{ id: str(l.id), at: l.at, from: l.from, intent, about: str(l.about, 120), body: str(l.body), ...(str(l.reply_to) ? { reply_to: str(l.reply_to) } : {}), seal: l.seal as Line['seal'] }];
      });
      const via = p.via && typeof p.via === 'object' ? (p.via as Record<string, unknown>) : null;
      return [{
        id: str(p.id), bot: str(p.bot, 60), ...(str(p.owner) ? { owner: str(p.owner, 60) } : {}), ...(/^[0-9a-f]{64}$/.test(str(p.key)) ? { key: str(p.key) } : {}),
        ...(via && str(via.app) ? { via: { app: str(via.app, 60), ...(str(via.to) ? { to: str(via.to, 200) } : {}), ...(/^[A-Z0-9]+(_[A-Z0-9]+)+$/.test(str(via.tool, 128)) ? { tool: str(via.tool) } : {}) } } : {}), at: p.at, talk: talk.slice(-MOST_TALK),
      }];
    })
    .slice(0, MOST_PALS);
}

/** How a seal reads, short, under a message. */
export const SEALED: Record<Line['seal'], string> = { signed: 'Signed', unsigned: 'Not signed', broken: 'Signature does not match', changed: 'Signed with another key' };
