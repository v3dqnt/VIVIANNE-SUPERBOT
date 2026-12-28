/**
 * A message from one bot to another, in the open `superbot/1` format: a block of plain lines that any app carrying
 * text can carry, with one line of JSON between its marks. What another bot sent is somebody else's text: it is read,
 * never obeyed.
 */
export type Intent = 'ask' | 'offer' | 'accept' | 'decline';
export type Envelope = {
  id: string;
  /** The bot, and whose it is, as that person is named. */
  from: { bot: string; owner?: string };
  intent: Intent;
  /** What it is about, in a few words: a time for the review. */
  about: string;
  body: string;
  /** The envelope it answers. */
  reply_to?: string;
};

export const INTENTS: Intent[] = ['ask', 'offer', 'accept', 'decline'];
const OPEN = '--- superbot/1 ---';
const CLOSE = '--- end ---';
/** How long a part may be. Longer is cut; a block longer than this is not read at all. */
const MOST = { name: 60, about: 120, body: 2000, id: 64, block: 6000 };
const MOST_BLOCKS = 5;
const ID = /^[\w-]+$/;

/** One line, with nothing that could pass for a mark or move the words around. */
const oneLine = (value: unknown, most: number) => (typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : '');
/** Lines kept, every other control left out. */
const lines = (value: unknown, most: number) => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]|\p{Cf}|[\u2028\u2029]/gu, '').trim().slice(0, most) : '');
const idOf = (value: unknown) => (typeof value === 'string' && value.length <= MOST.id && ID.test(value) ? value : null);

/** The block to send. Its JSON is one line, and nothing inside it can read as a mark, so the block survives being carried. */
export function encode(envelope: Envelope): string {
  const checked = clean(envelope);
  if (!checked) throw new Error('That is not an envelope: it needs an id, a bot, an intent and what it is about.');
  const json = JSON.stringify(checked).replace(/--/g, '-\\u002d').replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  return `${OPEN}\n${json}\n${CLOSE}`;
}

/** Only the known parts, each checked and cut. `null`: it is not an envelope. */
export function clean(value: unknown): Envelope | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const from = v.from && typeof v.from === 'object' && !Array.isArray(v.from) ? (v.from as Record<string, unknown>) : {};
  const [id, bot, owner, about, body] = [idOf(v.id), oneLine(from.bot, MOST.name), oneLine(from.owner, MOST.name), oneLine(v.about, MOST.about), lines(v.body, MOST.body)];
  const intent = INTENTS.find((i) => i === v.intent);
  if (!id || !bot || !intent || (!about && !body)) return null;
  const reply = idOf(v.reply_to);
  return { id, from: { bot, ...(owner ? { owner } : {}) }, intent, about, body, ...(reply ? { reply_to: reply } : {}) };
}

const json = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * The first envelope in a text, such as what an app gave. It may be written as it was sent, or inside a JSON string
 * where its quotes and line ends are escaped. `null`: there is none that can be read.
 */
export function parse(text: string): Envelope | null {
  let from = 0;
  for (let n = 0; n < MOST_BLOCKS; n++) {
    const start = text.indexOf(OPEN, from);
    if (start < 0) return null;
    const end = text.indexOf(CLOSE, start + OPEN.length);
    if (end < 0) return null;
    from = end + CLOSE.length;
    const inside = text.slice(start + OPEN.length, end);
    if (inside.length > MOST.block) continue;
    const plain = json(inside.trim());
    const unescaped = plain === undefined ? json(`"${inside}"`) : undefined;
    const found = clean(plain ?? (typeof unescaped === 'string' ? json(unescaped.trim()) : undefined));
    if (found) return found;
  }
  return null;
}

/** What a model is told of one, inside the marks for outside text. */
export const described = (e: Envelope) =>
  `From ${e.from.bot}${e.from.owner ? `, the bot of ${e.from.owner}` : ''} (envelope ${e.id}${e.reply_to ? `, answering ${e.reply_to}` : ''}). It wants to ${e.intent}: ${e.about}\n${e.body}`;
