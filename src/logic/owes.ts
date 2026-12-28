/** Who owes whom, and how much: one debt each, in the smallest unit of its money (paise, cents), so sums stay exact. */
export type Owed = {
  id: string;
  at: number;
  /** Who owes, and to whom. `me` is the person. */
  who: string;
  to: string;
  /** In paise, cents and the like. */
  amount: number;
  /** Its code: INR, USD. Different money is never added together. */
  currency: string;
  what: string;
  thread: string;
  /** When it was paid back. */
  settled?: number;
  /** Read in an app, such as a group chat, not told by the person: it counts only once they confirm it. */
  check?: true;
};
/** What is left between two people in one money, once what each owes the other is taken off. */
export type Net = { who: string; to: string; amount: number; currency: string };

export const ME = 'me';
/** Money without cents or paise. Every other is taken to have two places. */
const WHOLE = ['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX'];
/** In the smallest unit: a hundred crore rupees is plenty. */
const MOST_AMOUNT = 1e11;
const MOST_NAME = 60;
export const MOST_WHAT = 200;
/** How many are kept. What was paid back goes first, and no more are taken while this many are open. */
export const MOST_OWED = 300;
export const MOST_OPEN = 200;

const places = (currency: string) => (WHOLE.includes(currency) ? 0 : 2);

/** I, me and myself are the person; anyone else as they wrote them. `null`: not a name. */
export function party(value: unknown): string | null {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > MOST_NAME) return null;
  return /^(i|me|myself|the user)$/i.test(name) ? ME : name;
}

/** A three-letter code, INR when none was said. `null`: not one. */
export function currencyOf(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return 'INR';
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  const named: Record<string, string> = { '₹': 'INR', RS: 'INR', RUPEES: 'INR', '$': 'USD', DOLLARS: 'USD', '€': 'EUR', EUROS: 'EUR', '£': 'GBP', POUNDS: 'GBP' };
  const found = named[code] ?? code;
  return /^[A-Z]{3}$/.test(found) ? found : null;
}

/** 12.345 rupees as 1235 paise. `null`: not an amount that can be owed. */
export function toMinor(amount: unknown, currency: string): number | null {
  const n = typeof amount === 'number' ? amount : typeof amount === 'string' ? Number(amount.replace(/,/g, '')) : NaN;
  const minor = Math.round(n * 10 ** places(currency));
  return Number.isFinite(minor) && minor > 0 && minor <= MOST_AMOUNT ? minor : null;
}

/** 1235 paise as INR 12.35. */
export const money = (minor: number, currency: string) => `${currency} ${(minor / 10 ** places(currency)).toFixed(places(currency))}`;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** What is still open between each two people, in each money. Opposite debts cancel; a debt that cancels out is not listed. */
export function net(owes: Owed[]): Net[] {
  const pairs = new Map<string, Net>();
  for (const o of owes.filter((x) => !x.settled && !x.check)) {
    const [a, b] = [o.who, o.to].sort((x, y) => x.toLowerCase().localeCompare(y.toLowerCase()));
    const key = `${a!.toLowerCase()}\u0000${b!.toLowerCase()}\u0000${o.currency}`;
    // Counted as what the first of the two owes the second; below zero, the other way round.
    const had = pairs.get(key) ?? { who: a!, to: b!, amount: 0, currency: o.currency };
    had.amount += same(o.who, a!) ? o.amount : -o.amount;
    pairs.set(key, had);
  }
  return [...pairs.values()]
    .filter((p) => p.amount !== 0)
    .map((p) => (p.amount > 0 ? p : { who: p.to, to: p.who, amount: -p.amount, currency: p.currency }))
    .sort((x, y) => x.currency.localeCompare(y.currency) || y.amount - x.amount);
}

/** Rahul owes the user INR 500.00, as the model reads it. */
export const said = (name: string) => (name === ME ? 'the user' : name);
export const line = (o: { who: string; to: string; amount: number; currency: string }) => `${said(o.who)} owes ${said(o.to)} ${money(o.amount, o.currency)}`;

/** Kept: every open one, then what was paid back most lately. */
export function keep(owes: Owed[]): Owed[] {
  const room = MOST_OWED - owes.filter((o) => !o.settled).length;
  const paid = new Set(room > 0 ? owes.filter((o) => o.settled).slice(-room) : []);
  return owes.filter((o) => !o.settled || paid.has(o));
}

/** What was kept, read back safely: one that is missing a part, or whose amount is not whole and above zero, is left out. */
export function owedList(value: unknown): Owed[] {
  if (!Array.isArray(value)) return [];
  const ok = (o: Record<string, unknown>) =>
    typeof o.id === 'string' && typeof o.at === 'number' && typeof o.who === 'string' && typeof o.to === 'string' && Number.isSafeInteger(o.amount) && (o.amount as number) > 0 &&
    typeof o.currency === 'string' && typeof o.what === 'string' && typeof o.thread === 'string';
  return keep(
    value
      .filter((o): o is Record<string, unknown> => !!o && typeof o === 'object' && ok(o as Record<string, unknown>))
      .map((o) => ({ id: o.id, at: o.at, who: o.who, to: o.to, amount: o.amount, currency: o.currency, what: String(o.what).slice(0, MOST_WHAT), thread: o.thread, ...(typeof o.settled === 'number' ? { settled: o.settled } : {}), ...(o.check === true ? { check: true } : {}) }) as Owed),
  );
}


/** Whether a name is this one, whatever the case. */
export const isOf = (name: string) => (other: string) => same(name, other);

/**
 * A reminder to somebody of what they owe the person, from what is kept: what is left once opposite debts are taken off,
 * in each money, and what it was for. `null`: they owe the person nothing that counts.
 */
export function nudge(owes: Owed[], who: string): string | null {
  const left = net(owes).filter((n) => same(n.who, who) && n.to === ME);
  if (!left.length || who === ME) return null;
  const what = [...new Set(owes.filter((o) => !o.settled && !o.check && same(o.who, who) && o.to === ME).map((o) => o.what))];
  const sums = left.map((n) => money(n.amount, n.currency)).join(' and ');
  return `Hi ${left[0]!.who}, a small reminder: ${sums} ${left.length > 1 ? 'are' : 'is'} still open between us${what.length ? `, for ${what.join(', ')}` : ''}. No rush, whenever it suits you.`;
}

/** Rahul owes you INR 500.00, as the person reads it. */
export const shownLine = (o: { who: string; to: string; amount: number; currency: string }) =>
  `${o.who === ME ? 'You owe' : `${o.who} owes`} ${o.to === ME ? 'you' : o.to} ${money(o.amount, o.currency)}`;
