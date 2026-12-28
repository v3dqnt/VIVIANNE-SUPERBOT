import type { Message } from '../client/types';

type Listener = () => void;

/** What the bot is doing in this conversation. */
export type Mood = 'resting' | 'thinking' | 'writing';

/**
 * Messages outside React. The list reads the ids, which change only when a message is added; each row reads its own
 * message. So a streaming reply redraws one row, at most once a frame.
 */
export function chatStore(initial: Message[], nextFrame: (run: () => void) => void = requestAnimationFrame) {
  const byId = new Map(initial.map((m) => [m.id, m]));
  let ids = initial.map((m) => m.id);
  const onIds = new Set<Listener>();
  const onOne = new Map<string, Set<Listener>>();
  const onMood = new Set<Listener>();
  let mood: Mood = 'resting';
  let activity = '';
  const pending = new Map<string, Partial<Message>>();
  let waiting = false;

  function feel() {
    const open = ids.map((id) => byId.get(id)).filter((m) => m?.streaming);
    const now: Mood = open.length === 0 ? 'resting' : open.some((m) => m?.text) ? 'writing' : 'thinking';
    const next = open.at(-1)?.doing ?? '';
    if (now === mood && next === activity) return;
    activity = next;
    mood = now;
    onMood.forEach((run) => run());
  }

  function change(id: string, make: (m: Message) => Message) {
    const found = byId.get(id);
    if (!found) return;
    byId.set(id, make(found));
    onOne.get(id)?.forEach((run) => run());
  }

  function flush() {
    waiting = false;
    for (const [id, part] of pending) change(id, (m) => ({ ...m, ...part }));
    pending.clear();
    feel();
  }

  return {
    ids: () => ids,
    get: (id: string) => byId.get(id),
    before: (id: string) => byId.get(ids[ids.indexOf(id) - 1] ?? ''),
    activity: () => activity,
    mood: () => mood,
    subscribeMood(run: Listener) {
      onMood.add(run);
      return () => void onMood.delete(run);
    },
    add(message: Message) {
      byId.set(message.id, message);
      ids = [...ids, message.id];
      onIds.forEach((run) => run());
      feel();
    },
    /** Starts over with these. */
    reset(messages: Message[]) {
      pending.clear();
      byId.clear();
      messages.forEach((m) => byId.set(m.id, m));
      ids = messages.map((m) => m.id);
      onIds.forEach((run) => run());
      onOne.forEach((set) => set.forEach((run) => run()));
      feel();
    },
    patch(id: string, part: Partial<Message>) {
      pending.set(id, { ...pending.get(id), ...part });
      if (waiting) return;
      waiting = true;
      nextFrame(flush);
    },
    finish(id: string, failure?: string) {
      flush();
      change(id, (m) => ({ ...m, streaming: false, doing: undefined, failed: !!failure || !!m.failed, text: failure ? `${m.text}${m.text ? '\n' : ''}${failure}` : m.text }));
      feel();
    },
    subscribeIds(run: Listener) {
      onIds.add(run);
      return () => void onIds.delete(run);
    },
    subscribe(id: string, run: Listener) {
      const set = onOne.get(id) ?? new Set<Listener>();
      onOne.set(id, set.add(run));
      return () => void set.delete(run);
    },
  };
}

export type ChatStore = ReturnType<typeof chatStore>;
