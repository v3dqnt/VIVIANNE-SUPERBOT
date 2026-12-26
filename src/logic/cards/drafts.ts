import { type Card, clean, type Item } from './card';
import { appOf } from './kinds';
import { say, wordsOf } from './read';

type Fields = Record<string, unknown>;

/** Words that reach other people. */
const TELLS = ['COMMENT', 'FORWARD', 'MESSAGE', 'POST', 'PUBLISH', 'REPLY', 'REVIEW', 'SEND', 'TWEET'];
const LOOKS = ['CHECK', 'COUNT', 'DELETE', 'DISMISS', 'FETCH', 'FIND', 'GET', 'LIST', 'LISTS', 'MARK', 'MOVE', 'PIN', 'QUERY', 'READ', 'REMOVE', 'RETRIEVE', 'SEARCH', 'STAR', 'TRASH', 'UNPIN'];
/** Speaks to other people for the person, so they see it first, whatever else it may do by itself. */
export function tells(slug: string): boolean {
  const words = slug.split('_');
  return words.some((w) => TELLS.includes(w)) && !words.some((w) => LOOKS.includes(w)) && !/_DRAFT$/.test(slug);
}
/** Sends something by its number alone, so nobody could see what it is. */
export const blind = (slug: string) => /_SEND_(\w+_)?DRAFT$|_PUBLISH_(\w+_)?DRAFT$/.test(slug);

const TO = ['recipient_email', 'to', 'to_email', 'to_emails', 'extra_recipients', 'to_recipients', 'recipients', 'to_number', 'channel', 'channel_id', 'chat_id', 'subreddit', 'participant_id', 'user'];
const CC = ['cc', 'cc_emails', 'cc_recipients'];
const BCC = ['bcc', 'bcc_emails', 'bcc_recipients'];
const SUBJECT = ['subject', 'title'];
const BODY = ['body', 'message_body', 'markdown_text', 'text', 'content', 'comment', 'message', 'commentary', 'additional_text', 'comment_text', 'caption'];

export type Draft = {
  app: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body: string;
  /** Everything else that would be sent, by its name. Nothing is left out: a copy to a stranger must not go unseen. */
  rest: [name: string, value: unknown][];
  /** What it answers or passes on. */
  about?: Item | 'unknown';
};

const people = (value: unknown): string[] => (Array.isArray(value) ? value.map((v) => say(v)) : say(value).split(/\s*[,;]\s*/)).map((v) => clean(v).trim()).filter(Boolean);

/** A call that speaks to people, as what it is: a letter. `seen` are the cards of its conversation. */
export const draftOf = (slug: string, args: Fields, seen: Card[] = []): Draft | null => (tells(slug) ? letter(slug, args, seen) : null);

function letter(slug: string, args: Fields, seen: Card[] = []): Draft | null {
  const left = new Map(Object.entries(args).filter(([, v]) => v !== null && v !== undefined && v !== ''));
  const all = (names: string[]) => names.flatMap((n) => {
    const value = left.get(n);
    left.delete(n);
    return value === undefined ? [] : people(value);
  });
  const one = (names: string[]) => {
    const name = names.find((n) => say(left.get(n)));
    const value = name ? say(left.get(name)) : '';
    if (name) left.delete(name);
    return value;
  };
  const draft = { app: appOf(slug), to: all(TO), cc: all(CC), bcc: all(BCC), subject: clean(one(SUBJECT)), body: wordsOf(one(BODY)) };
  if (!draft.body && !draft.subject) return null;
  if (left.get('user_id') === 'me') left.delete('user_id');
  if (left.get('is_html') === false) left.delete('is_html');
  const [thread, message] = [say(left.get('thread_id') ?? left.get('thread_ts')), say(left.get('message_id'))];
  let about: Draft['about'];
  if (thread || message) {
    about = seen.toReversed().flatMap((c) => c.items).find((i) => (!!message && i.ids.message === message) || (!!thread && i.ids.thread === thread)) ?? 'unknown';
    if (about !== 'unknown') for (const key of ['thread_id', 'thread_ts', 'message_id']) left.delete(key);
  }
  return { ...draft, rest: [...left], ...(about ? { about } : {}) };
}

/** Whether one takes the other's place: the same way of sending, to the same people, about the same thing. */
export function replaces(slug: string, args: Fields, old: Fields): boolean {
  const key = (a: Fields) => {
    const d = draftOf(slug, a);
    return d && JSON.stringify([d.to.toSorted(), say(a.thread_id ?? a.thread_ts ?? a.message_id), say(a.issue_number ?? a.pull_number)]);
  };
  const now = key(args);
  return !!now && now === key(old);
}

/** What is shown once it is sent, or kept in the app as a draft. */
export function letterCard(slug: string, args: Fields, at: number): Card | null {
  const kept = /_CREATE_(\w+_)?DRAFT$/.test(slug);
  const draft = kept || tells(slug) ? letter(slug, args) : null;
  if (!draft) return null;
  const mail = draft.app === 'gmail' || draft.app === 'outlook';
  const to = [...draft.to, ...draft.cc].join(', ');
  return { kind: mail ? 'mail' : 'chat', app: draft.app, items: [{ title: draft.subject || (to ? `To ${to}` : 'Sent'), ...(draft.subject && to ? { from: `To ${to}` } : {}), text: draft.body, at, state: kept ? 'Draft' : 'Sent', ids: {} }] };
}
