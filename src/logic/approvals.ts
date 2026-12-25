/** How long a question stays open (`crates/bots` `needs_you::OPEN_MS`). */
export const OPEN_MS = 24 * 60 * 60 * 1000;

// The service sends no "destructive" flag, so it is judged here, and anything not clearly additive counts.
const ADDITIVE = ['add', 'comment', 'create', 'draft', 'get', 'list', 'open', 'read', 'search'];
const RISKY = [
  'archive', 'close', 'delete', 'deploy', 'destroy', 'drop', 'force', 'merge', 'overwrite', 'publish', 'push',
  'release', 'remove', 'reset', 'revoke', 'send', 'transfer', 'update', 'write',
];

const words = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const risky = (text: string) => words(text).some((w) => RISKY.includes(w));
// Keys whose text says what the call does; free text such as a title is not judged.
const MODE_KEYS = ['action', 'method', 'mode', 'operation'];

function hasRiskyFlag(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(
    ([key, v]) => (v === true && risky(key)) || (typeof v === 'string' && MODE_KEYS.includes(key.toLowerCase()) && risky(v)) || hasRiskyFlag(v),
  );
}

export function destructive(tool: string, args: unknown): boolean {
  const name = words(tool.split('__').pop() ?? '');
  return !ADDITIVE.includes(name[0] ?? '') || name.some((w) => RISKY.includes(w)) || hasRiskyFlag(args);
}

export type Step = 'asking' | 'confirming' | 'allowed' | 'refused' | 'expired';
export type Press = 'allow' | 'confirm' | 'cancel' | 'refuse';

type Context = { destructive: boolean; askedAt: number; now: number; mayApprove: boolean };

/** What a button press does. An answered or expired question stays that way, so a second tap does nothing. */
export function press(step: Step, event: Press, at: Context): Step {
  if (step !== 'asking' && step !== 'confirming') return step;
  if (at.now - at.askedAt > OPEN_MS) return 'expired';
  if (event === 'refuse') return 'refused';
  if (event === 'cancel') return 'asking';
  if (!at.mayApprove) return step;
  if (event === 'allow' && step === 'asking') return at.destructive ? 'confirming' : 'allowed';
  if (event === 'confirm' && step === 'confirming') return 'allowed';
  return step;
}

/** Characters that hide or reorder text, shown as codes. New lines and tabs stay. */
export function plain(text: string): string {
  return text.replace(
    /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/** Letters first, nothing that could pass for a number, a list, a quote or a new line. */
const BARE = /^[\p{L}@~/](?:[^"\\\u0000-\u001f]*[^"\\\s\u0000-\u001f])?$/u;
const LITERAL = /^(?:true|false|null)$/;

function exact(value: unknown): string {
  if (typeof value === 'string' && BARE.test(value) && !LITERAL.test(value)) return plain(value);
  return plain(JSON.stringify(value, null, 2) ?? 'null');
}

/** Every argument, one to a row, exactly: text that could be read as anything else keeps its quotes, names too. */
export function argRows(args: unknown): [name: string, value: string][] {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return [['arguments', exact(args)]];
  return Object.entries(args).map(([name, value]) => [exact(name), exact(value)]);
}

/** `mcp__github__delete_branch` as "Delete branch", on "github". */
export function toolTitle(tool: string): { what: string; where: string | null } {
  const [, server, ...rest] = tool.split('__');
  if (!server || !rest.length) return { what: plain(tool), where: null };
  const what = words(rest.join(' ')).join(' ');
  return { what: what.charAt(0).toUpperCase() + what.slice(1), where: plain(server) };
}

/** How long is left to answer, or `null` when it is over. */
export function timeLeft(askedAt: number, now: number): string | null {
  const ms = askedAt + OPEN_MS - now;
  if (ms <= 0) return null;
  return ms < 60 * 60 * 1000 ? `${Math.ceil(ms / 60_000)} min left` : `${Math.floor(ms / 3_600_000)} h left`;
}
