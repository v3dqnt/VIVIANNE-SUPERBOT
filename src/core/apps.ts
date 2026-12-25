/** The names of app tools, and what may happen without a yes. */
const READS = ['CHECK', 'COUNT', 'DESCRIBE', 'FETCH', 'FIND', 'GET', 'LIST', 'LOOKUP', 'QUERY', 'READ', 'RETRIEVE', 'SEARCH', 'VIEW'];
/** Taking something away, or money. It always waits for the person. */
const GRAVE = [
  'ARCHIVE', 'BUY', 'CANCEL', 'CHARGE', 'CHECKOUT', 'CLEAR', 'DELETE', 'DESTROY', 'DROP', 'EMPTY', 'ERASE', 'MERGE', 'ORDER', 'PAY', 'PAYMENT', 'PAYOUT',
  'PURCHASE', 'PURGE', 'REFUND', 'REMOVE', 'RESET', 'REVOKE', 'SUBSCRIBE', 'TRANSFER', 'TRASH', 'UNSUBSCRIBE', 'WIPE', 'WITHDRAW',
];
/** Anything that changes something, so a name with one of these does not only read. */
const ACTS = [
  ...GRAVE, 'ACCEPT', 'ADD', 'APPEND', 'APPROVE', 'ASSIGN', 'BATCH', 'CLOSE', 'COMMENT', 'COPY', 'CREATE', 'DEPLOY', 'EDIT', 'EXECUTE', 'FORWARD', 'INSERT',
  'INVITE', 'MARK', 'MODIFY', 'MOVE', 'PATCH', 'POST', 'PUBLISH', 'PUSH', 'PUT', 'RENAME', 'REPLACE', 'REPLY', 'RUN', 'SEND', 'SET', 'SHARE', 'START', 'STOP',
  'SUBMIT', 'TRIGGER', 'UPDATE', 'UPLOAD', 'UPSERT', 'WRITE',
];

/** What reaches other people, or runs something. */
const OUTWARD = ['COMMENT', 'DEPLOY', 'EXECUTE', 'FORWARD', 'INVITE', 'POST', 'PUBLISH', 'PUSH', 'REPLY', 'RUN', 'SEND', 'SHARE', 'SUBMIT', 'TRIGGER'];

const words = (slug: string) => slug.toUpperCase().split(/[^A-Z0-9]+/);
const has = (slug: string, list: string[]) => words(slug).some((w) => list.includes(w));

export const isSlug = (tool: unknown): tool is string => typeof tool === 'string' && /^[A-Z0-9]+(_[A-Z0-9]+)+$/.test(tool) && tool.length <= 128;
/** By its name. Composio's own mark is asked as well, since a session that only reads refuses the rest. */
export const reads = (slug: string) => has(slug, READS) && !has(slug, ACTS);
export const grave = (slug: string) => has(slug, GRAVE);
/** Could carry words out of the phone: by what it does, or by an address or a link in what it is given. */
export const outward = (slug: string, args: unknown) => has(slug, OUTWARD) || /[^\s"@]+@[^\s"@]+\.|https?:\/\//i.test(JSON.stringify(args ?? null));

/** Names an address on the web. Even a tool that only reads would carry words there. */
export const leads = (args: unknown) => /https?:|www\.|[\w-]+\.[a-z]{2,}[/?]/i.test(JSON.stringify(args ?? null));

/** `GMAIL_SEND_EMAIL` as the bot's rules name it: `mcp__gmail__GMAIL_SEND_EMAIL`. */
export const ruled = (slug: string) => `mcp__${slug.split('_')[0]!.toLowerCase()}__${slug}`;
export const slugOf = (tool: string) => tool.split('__').slice(2).join('__');

/** `GMAIL_SEND_EMAIL` as "Gmail: send email". */
export function spoken(slug: string): string {
  const [app = '', ...rest] = slug.toLowerCase().split('_');
  return `${app.charAt(0).toUpperCase()}${app.slice(1)}: ${rest.join(' ')}`;
}

/** The assistant's own tools, as the same rules name them. */
export const WORK = 'mcp__superbot__start_work';
export const OWN_READS = ['mcp__superbot__recall', 'mcp__superbot__find_app_tools'];
