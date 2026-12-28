import { permitted } from './permissions';
import { type Card, card, type Item } from '../logic/cards/card';
import { after, deedsOf, filled } from '../logic/cards/deeds';
import { toCard } from '../logic/cards/kinds';
import type { Desk } from './desk';
import type { Maps } from './maps';
import { TAKEN } from './permissions';

/** Where a thing is shown: the message, which of its cards, and which thing on it. */
export type Spot = { thread: string; message: string; card: number; item: number };

/** What the person does on a card. Their tap is the yes, so nothing asks again. */
export function acts(desk: Desk, maps: Maps) {
  const { deps } = desk;
  const busy = new Set<string>();
  const read = (at: Spot): Card | undefined => desk.thread(at.thread)?.messages.find((m) => m.id === at.message)?.cards?.[at.card];

  function change(at: Spot, make: (one: Card) => Card) {
    const all = desk.thread(at.thread)?.messages.find((m) => m.id === at.message)?.cards;
    const made = all?.[at.card] && card(make(all[at.card]!));
    if (made) desk.patch(at.thread, at.message, { cards: all!.map((c, n) => (n === at.card ? made : c)) });
  }
  const put = (at: Spot, item: Item) => change(at, (c) => ({ ...c, items: c.items.map((i, n) => (n === at.item ? item : i)) }));

  /** One at a time on one thing, so a second tap while the first is under way does nothing. */
  async function once<T>(at: Spot, run: () => Promise<T>): Promise<T | undefined> {
    const key = JSON.stringify(at);
    if (busy.has(key)) return undefined;
    busy.add(key);
    try {
      return await run();
    } finally {
      busy.delete(key);
    }
  }

  return {
    act: (at: Spot, key: string, typed = '') =>
      once(at, async () => {
        const one = read(at);
        const item = one?.items[at.item];
        const deed = one && item && deedsOf(one.app, one.kind, item).find((d) => d.key === key);
        if (!deed || item.did === deed.did) throw new Error('That cannot be done here any more.');
        if (deed.into && !typed.trim()) throw new Error('Write something first.');
        if (!permitted(desk.world(), at.thread, deed.slug)) throw new Error(TAKEN);
        const apps = deps.apps();
        if (!apps) throw new Error('Sign in again to use your apps.');
        const args = filled(deed, typed.trim());
        if (deed.how === 'look') {
          const ran = await apps.run('look', deed.slug, args);
          const fresh = ran.ok ? toCard(deed.slug, args, ran.text)?.items[0] : undefined;
          if (!fresh) throw new Error('It could not be opened here. Open it in its app instead.');
          return put(at, { ...item, ...fresh, ids: { ...item.ids, ...fresh.ids, whole: '1' } });
        }
        const ran = await apps.run('all', deed.slug, args);
        desk.log(`${deed.did}: ${item.title}`, ran.ok ? 'You did this from a card.' : 'You tried this from a card, and it did not work.', ran.ok ? 'done' : 'failed', at.thread);
        if (!ran.ok) throw new Error(`It did not work: ${ran.text.slice(0, 200)}`);
        // Read again: something else on the card may have changed meanwhile.
        put(at, after(deed, read(at)?.items[at.item] ?? item));
        // Not lost if the app is closed right after.
        await desk.save().catch(() => {});
      }),
    route: (at: Spot, by: 'walk' | 'cycle' | 'drive') =>
      once(at, async () => {
        const item = read(at)?.items[at.item];
        if (item?.lat === undefined) throw new Error('This place is not on the map.');
        const { card: made, text, failed } = await maps.way('me', item, by);
        if (failed || !made?.route) throw new Error(text.startsWith('Error: where') ? 'Where you are is not known. Allow location for Vivianne in the phone’s settings.' : text.replace(/^Error: /, ''));
        const { route } = made;
        change(at, (c) => ({ ...c, items: [item, ...c.items.filter((i) => i !== item)], route }));
      }),
  };
}
