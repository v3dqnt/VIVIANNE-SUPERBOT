import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { hubSignIn } from '../client/hub';
import type { CallApproval, JobApproval } from '../client/types';
import { turnsOver } from '../core/waiting';
import type { Question, World } from '../core/world';
import { needs } from '../logic/needs';
import { OPEN_MS } from '../logic/approvals';
import { answer, type Outcome } from '../logic/answer';
import { answered, type Loaded, NOTHING, recalled, shown } from '../logic/devices';
import type { Machine, Say } from '../logic/jobs';
import { REDIRECT, type SignInFlow, signInFlow } from '../logic/signIn';
import { base, type Engine, engine, type Now } from '../phone/engine';

type State = Now & {
  engine: Engine;
  /** Signing in through the browser. `null` when no service address is set. */
  signIn: SignInFlow | null;
  /** The computers and cloud machines that do jobs. */
  machines: Loaded<Machine[]>;
  /** What a job that runs now asks. */
  asks: Loaded<JobApproval[]>;
  /** Looks at the computers and what they ask. */
  refresh(): Promise<void>;
  /** Removes a computer from the account, and at once from what is remembered. */
  forgetMachine(id: string): Promise<void>;
  decide(id: string, say: Say): Promise<Outcome>;
};

const Context = createContext<State | null>(null);

export function useApp(): State {
  const state = use(Context);
  if (!state) throw new Error('useApp outside AppProvider');
  return state;
}

/** One part of the assistant's world. `pick` gives something that is the same object while it has not changed. */
export function useWorld<T>(pick: (world: World) => T): T {
  const { bot } = useApp();
  const read = () => pick(bot.world());
  return useSyncExternalStore(bot.subscribe, read, read);
}

const browser = (on: Engine): SignInFlow | null =>
  !base ? null : signInFlow({
    ...hubSignIn(base),
    async open(url) {
      const back = await WebBrowser.openAuthSessionAsync(url, REDIRECT);
      return back.type === 'success' ? back.url : null;
    },
    random: Crypto.getRandomBytes,
    sha256: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text, { encoding: Crypto.CryptoEncoding.BASE64 }),
    signedIn: on.signedIn,
  });

function Running({ on, children }: { on: Engine; children: ReactNode }) {
  const now = useSyncExternalStore(on.subscribe, on.now, on.now);
  const [signIn] = useState(() => browser(on));
  // What was loaded for one person is not shown to the next.
  type Seen = { of: Now['service']; machines: Loaded<Machine[]>; asks: Loaded<JobApproval[]> };
  const { service } = now;
  const [seen, setSeen] = useState<Seen>({ of: null, machines: NOTHING, asks: NOTHING });
  const mine = seen.of === service ? seen : null;

  const user = now.person?.user ?? null;
  const change = useCallback(
    (part: (was: Seen) => Partial<Seen>) =>
      setSeen((was) => {
        const old = was.of === service ? was : { of: service, machines: NOTHING, asks: NOTHING };
        return { ...old, ...part(old) };
      }),
    [service],
  );
  useEffect(() => {
    if (service && user) void on.known.read(user).then(({ machines }) => change((was) => ({ machines: recalled(machines)(was.machines) })));
  }, [on, service, user, change]);

  const refresh = useCallback(async () => {
    const computers = service?.computers;
    if (!computers) return;
    const [machines, asks] = await Promise.all([computers.machines().catch(() => null), computers.approvals().catch(() => null)]);
    change((was) => ({ machines: answered(machines)(was.machines), asks: answered(asks)(was.asks) }));
    if (machines && user) void on.known.keep(user, (had) => ({ ...had, machines })).catch(() => {});
  }, [on, service, user, change]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- it sets what the service answered, later
  useEffect(() => void refresh(), [refresh]);

  const machines = useMemo(() => shown(mine?.machines ?? NOTHING), [mine?.machines]);
  const value: State = {
    ...now,
    engine: on,
    signIn,
    machines,
    asks: mine?.asks ?? NOTHING,
    refresh,
    async forgetMachine(id) {
      if (!service) return;
      await service.computers.forgetMachine(id);
      change((was) => ({ machines: { ...was.machines, data: was.machines.data?.filter((m) => m.id !== id) ?? null } }));
      if (user) await on.known.keep(user, (had) => ({ ...had, machines: had.machines?.filter((m) => m.id !== id) })).catch(() => {});
    },
    async decide(id, say) {
      if (!service) return 'failed';
      const { outcome, open } = await answer(service.computers, id, say);
      setSeen((was) => {
        const data = open ?? (outcome === 'counted' ? (was.asks.data?.filter((a) => a.id !== id) ?? null) : was.asks.data);
        return { ...was, asks: { ...was.asks, data } };
      });
      return outcome;
    },
  };
  return <Context value={value}>{children}</Context>;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [on, setOn] = useState<Engine | null>(null);
  useEffect(() => void engine().then(setOn), []);
  return on && <Running on={on}>{children}</Running>;
}



type Ask = Question | CallApproval | JobApproval;

/** What it asks the person, in the conversation it is about, or in this one when that is not on the phone. */
export function useAsks(): { here: Ask[]; elsewhere: { ask: Ask; thread: string }[] } {
  const { asks } = useApp();
  const works = useWorld((w) => w.works);
  const questions = useWorld((w) => w.questions);
  const items = useWorld((w) => w.waiting.items);
  const threads = useWorld((w) => w.threads);
  const current = useWorld((w) => w.current);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (!items.length) return;
    const timer = setInterval(() => tick(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [items.length]);
  return useMemo(() => {
    const all: { ask: Ask; thread?: string }[] = [
      ...(asks.data ?? []).map((ask) => ({ ask, thread: works.find((w) => w.job === ask.id.split('/')[0])?.thread })),
      ...items
        .filter((n) => n.asked_ms + OPEN_MS > now)
        .map((n) => ({ ask: { kind: 'call', id: String(n.id), tool: n.tool, args: (n.args ?? {}) as Record<string, unknown>, why: n.why ?? '', askedAt: n.asked_ms } satisfies CallApproval, thread: n.thread })),
      ...questions.map((ask) => ({ ask, thread: ask.thread })),
    ];
    const here: Ask[] = [];
    const elsewhere: { ask: Ask; thread: string }[] = [];
    for (const { ask, thread } of all) {
      if (thread && thread !== current && threads.some((t) => t.id === thread)) elsewhere.push({ ask, thread });
      else here.push(ask);
    }
    return { here, elsewhere };
  }, [works, questions, items, threads, current, asks.data, now]);
}

/** The conversations whose turn is over, for the person to go on with. */
export function useOver() {
  const threads = useWorld((w) => w.threads);
  const works = useWorld((w) => w.works);
  const since = useWorld((w) => w.since);
  const [now] = useState(Date.now);
  return useMemo(() => turnsOver({ threads, works, since }, now), [threads, works, since, now]);
}

/** Both the tab badge and the page count the same outstanding decisions. */
export function useNeeds() {
  const { here, elsewhere } = useAsks();
  const current = useWorld((w) => w.current);
  const change = useWorld((w) => w.management);
  const drafts = useWorld((w) => w.promptDrafts);
  const team = useWorld((w) => w.keptBots);
  const retired = useWorld((w) => w.retiredThreads);
  const finished = useOver();
  return needs({ current, management: change, promptDrafts: drafts, keptBots: team, retiredThreads: retired }, here, elsewhere, finished);
}
