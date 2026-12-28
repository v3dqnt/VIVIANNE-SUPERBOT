import * as Crypto from 'expo-crypto';
import { AppState } from 'react-native';

import { type Bot as Computers, botClient } from '../client/bot';
import { hubAddress, type Hub, hubClient, sessionToken } from '../client/hub';
import { entered, type KeyNote, NO_NOTE, readNote, syncKey } from '../core/accountKey';
import { type Assistant, assistant } from '../core/assistant';
import { places } from '../core/places';
import { web } from '../core/web';
import { composio, type Composio } from '../core/composio';
import type { Deps, Note } from '../core/desk';
import { memoryClient, type MemoryClient } from '../core/memory';
import { BRAIN, type Brain, type Sarvam, sarvam } from '../core/sarvam';
import { accountThreads, type AccountThreads } from '../core/threads';
import { mayRing } from '../logic/call';
import { chatStore, type ChatStore } from '../logic/chatStore';
import { knownDevices } from '../logic/devices';
import type { Choice } from '../logic/jobs';
import { type Models, readModels, readPerson, type Person } from '../logic/kept';
import { readSettings, type Settings, type Switch } from '../logic/settings';
import { keptFile } from '../ui/files';
import { clerkSignOut, clerkToken } from './clerk';
import { signer } from './device';
import { disk, forgetFiles } from './disk';
import { askToNotify, type Carried, forgetNotes, notify, plan } from './notes';
import { hush, recorded } from './sound';
import { forgetOldKeys, store } from './storage';
import { fence } from './fence';
import { where } from './where';

/** Test builds may talk to a stand-in on the developer's machine. */
const SARVAM = __DEV__ ? process.env.EXPO_PUBLIC_SARVAM_URL : undefined;

/** Model requests a day it may spend with nobody asking. */
export const STEPS = 150;
const TICK_MS = 60_000;
/** How long signing out waits for what was not sent. */
const LAST_SYNC_MS = 8000;

export type Service = { hub: Hub; memory: MemoryClient; computers: Computers; threads: AccountThreads };
export type Now = {
  bot: Assistant;
  chat: ChatStore;
  settings: Settings;
  models: Models;
  sarvam: Sarvam | null;
  /** Their account has the key too, for their other devices. */
  shared: boolean;
  /** Through their account. */
  apps: Composio | null;
  person: { user: string; name: string | null } | null;
  /** The service wants them to sign in again. What is on the phone stays theirs. */
  stale: boolean;
  service: Service | null;
  /** The bot is calling, with what it has to say. */
  ringing: Carried | null;
};

/** The Vivianne service. A build may name another one. */
export const base = hubAddress(process.env.EXPO_PUBLIC_HUB_URL || 'https://www.ninesi.xyz/vivianne', __DEV__);

async function start() {
  const [settings, models, person, sarvamKey, note] = await Promise.all([
    store.settings.load().then(readSettings, () => readSettings(null)),
    store.models.load().then(readModels, () => readModels(null)),
    store.person.load().then(readPerson, () => null),
    store.sarvam.load().catch(() => null),
    store.sarvamNote.load().catch(() => null),
  ]);
  void forgetOldKeys().catch(() => {});
  const listeners = new Set<() => void>();
  let looking = false;
  let calling = false;
  let who: Person | null = null;
  let mindKey = sarvamKey;
  let keyNote = readNote(note, !!sarvamKey);

  const known = knownDevices(disk, () => who?.user ?? null);
  const minds = (key: string | null) => (key ? sarvam({ key, base: SARVAM }) : null);
  const hands = (service: Service | null) => (service ? composio(service.hub.call) : null);

  async function serve(of: Person): Promise<Service | null> {
    if (!base) return null;
    const hub = hubClient({
      base,
      token: of.token,
      // Asking again for one that Clerk gave needs nobody. One from the browser ends when it ends.
      renew:
        of.by === 'clerk'
          ? async () => {
              const proof = await clerkToken();
              if (!proof || who?.user !== of.user) return null;
              const token = await sessionToken(base, proof);
              who = { ...who, token };
              await store.person.save(JSON.stringify(who)).catch(() => {});
              return token;
            }
          : undefined,
      onRefused: () => now.service?.hub === hub && set({ stale: true }),
    });
    return {
      hub,
      memory: await memoryClient({ owner: of.user, call: hub.call, disk, uuid: Crypto.randomUUID }),
      computers: botClient(hub.call, { sha256: (bytes) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes), uuid: Crypto.randomUUID, signer }),
      threads: accountThreads(hub.call),
    };
  }

  function tell(note: Note) {
    if (!now.settings.notifications) return;
    const rings = note.call === 'asked' ? now.settings.botCalls : !!note.call && mayRing(now.settings.botCalls, now.bot.world().paused, new Date());
    void notify({ ...note, call: rings ? note.call : undefined }).catch(() => {});
  }

  who = base ? person : null;
  // Signed in, and with a key, from before keys went to the account.
  if (who && !keyNote.owner) keyNote = entered(keyNote, mindKey, who.user).note;
  const chat = chatStore([]);
  const first = who && (await serve(who));
  const deps: Deps = {
    user: () => who?.user ?? null,
    ownerName: () => who?.name ?? null,
    signer: () => (who ? signer() : Promise.resolve(null)),
    disk,
    uuid: Crypto.randomUUID,
    now: Date.now,
    chat,
    sarvam: () => now.sarvam,
    brain: () => now.models.brain,
    apps: () => now.apps,
    web: () => (now.service ? web(now.service.hub.call) : null),
    places: places(fetch),
    where,
    computers: () => now.service?.computers ?? null,
    memory: () => now.service?.memory ?? null,
    account: () => now.service?.threads ?? null,
    language: () => now.settings.language,
    // A kept bot the person chose brings its model and language, as if picked in Settings.
    choose: ({ brain, language }) => {
      if (brain) choose({ brain });
      if (language !== undefined) speakIn(language);
    },
    auto: () => now.settings.auto,
    review: () => now.settings.review,
    steps: () => STEPS,
    sound: recorded,
    file: keptFile,
    notify: tell,
    schedule(reminders) {
      const list = now.settings.notifications ? reminders : [];
      void plan(list, now.settings.botCalls).catch(() => {});
    },
    fence: (placed) => void fence(placed).catch(() => {}),
    looking: () => ((looking || calling) && AppState.currentState === 'active' ? now.bot.world().current : null),
  };

  let now: Now = {
    // Nothing asks for it before it is here: the desk only reads `user` and `disk` while it opens.
    bot: undefined as never,
    chat,
    settings,
    models,
    sarvam: minds(sarvamKey),
    shared: !!who && keyNote.rev > 0 && !keyNote.todo,
    apps: hands(first),
    person: who && { user: who.user, name: who.name },
    stale: false,
    service: first,
    ringing: null,
  };
  now.bot = await assistant(deps);
  now.bot.resume();
  void now.service?.computers.join().catch(() => {});

  function set(part: Partial<Now>) {
    now = { ...now, ...part };
    listeners.forEach((run) => run());
  }

  /** The key as it is now, and what the account knows of it. On the phone first, whatever comes of the rest. */
  async function keep(next: { note: KeyNote; key: string | null }) {
    const changed = next.key !== mindKey;
    mindKey = next.key;
    keyNote = next.note;
    set({ shared: !!keyNote.rev && !keyNote.todo, ...(changed ? { sarvam: minds(mindKey) } : {}) });
    if (changed) await (mindKey ? store.sarvam.save(mindKey) : store.sarvam.forget());
    await store.sarvamNote.save(JSON.stringify(keyNote));
  }
  /** Brings the key to the person's other devices, or from them. */
  async function shareKey() {
    const [service, had] = [now.service, keyNote];
    if (!service || !had.owner || had.owner !== who?.user) return;
    const got = await syncKey(service.hub.call, had, mindKey);
    // They changed it here, or left, while it was on its way: that counts, and goes next time.
    if (got && had === keyNote) await keep(got);
  }

  // Signing in and out each take a moment, and are done one after the other.
  let changing: Promise<unknown> = Promise.resolve();
  const oneByOne = <T,>(run: () => Promise<T>): Promise<T> => {
    const mine = changing.catch(() => {}).then(run);
    changing = mine;
    return mine;
  };

  async function enter(token: string, by: Person['by']) {
    if (!base) throw new Error('This copy of the app has no service address.');
    const { user, name } = await hubClient({ base, token, onRefused: () => {} }).account();
    const next: Person = { user, name, token, by };
    await store.person.save(JSON.stringify(next));
    if (who && who.user !== user) {
      await now.service?.memory.close();
      await store.device.forget();
      await known.forget();
      // It was on a computer of theirs.
      choose({ worker: null });
    }
    who = next;
    await keep(entered(keyNote, mindKey, user));
    const service = await serve(next);
    set({ service, person: { user, name }, stale: false, apps: hands(service) });
    if (!(await now.bot.adopt(user))) {
      // Another person had this phone: nothing of theirs is shown, or goes along.
      await now.bot.close();
      set({ bot: await assistant(deps, true) });
      await now.bot.save();
      void fence([]).catch(() => {});
    }
    void askToNotify().catch(() => {});
    void service?.computers.join().catch(() => {});
    void shareKey().catch(() => {});
    void now.bot.tick().catch(() => {});
  }

  async function leave() {
    hush();
    const { service, bot } = now;
    await Promise.race([Promise.all([bot.sync(), shareKey(), service?.computers.quit()].map((p) => Promise.resolve(p).catch(() => {}))), new Promise((done) => setTimeout(done, LAST_SYNC_MS))]);
    who = null;
    mindKey = null;
    keyNote = NO_NOTE;
    await known.forget().catch(() => {});
    await bot.close();
    await service?.memory.close();
    await Promise.all(Object.values(store).filter((s) => s !== store.settings).map((s) => s.forget().catch(() => {})));
    set({ service: null, person: null, stale: false, sarvam: null, shared: false, apps: null, models: readModels(null), ringing: null });
    set({ bot: await assistant(deps, true) });
    await now.bot.save();
    void fence([]).catch(() => {});
    forgetFiles();
    await Promise.all([forgetNotes(), service?.hub.signOut(), clerkSignOut()].map((p) => Promise.resolve(p).catch(() => {})));
  }

  function speakIn(language: string) {
    set({ settings: { ...now.settings, language } });
    void store.settings.save(JSON.stringify(now.settings)).catch(() => {});
  }

  function choose(part: Partial<Models>) {
    set({ models: { ...now.models, ...part } });
    void store.models.save(JSON.stringify(now.models)).catch(() => {});
  }

  return {
    now: () => now,
    /** Their devices as last heard of. */
    known,
    subscribe(run: () => void) {
      listeners.add(run);
      return () => void listeners.delete(run);
    },
    /** What is said on a call is not also sent as a notification. */
    setCalling: (on: boolean) => void (calling = on),
    setLooking(on: boolean) {
      looking = on;
      const { current } = now.bot.world();
      if (on && current) now.bot.seen(current);
    },

    /** With a token from the page in the browser. */
    signedIn: (token: string) => oneByOne(() => enter(token, 'browser')),
    /** With the session Clerk opened in the app. */
    signedInWithClerk: () =>
      oneByOne(async () => {
        const proof = await clerkToken();
        if (!proof || !base) throw new Error('The sign-in did not finish. Try again.');
        await enter(await sessionToken(base, proof), 'clerk');
      }),
    signOut: () => oneByOne(leave),

    /** Tries the key before keeping it. Gives the models it can use. */
    async useSarvam(key: string): Promise<Brain[]> {
      const mind = sarvam({ key, base: SARVAM });
      await mind.think(BRAIN, [{ role: 'user', content: 'Say OK.' }]);
      const brains = await mind.brains().catch(() => []);
      await keep({ key, note: { ...keyNote, owner: who?.user ?? null, todo: 'send' } });
      void shareKey().catch(() => {});
      void askToNotify().catch(() => {});
      return brains;
    },
    async forgetSarvam() {
      await keep({ key: null, note: { ...keyNote, todo: who ? 'remove' : '' } });
      void shareKey().catch(() => {});
    },
    speakIn,
    setSetting(key: Switch, on: boolean) {
      set({ settings: { ...now.settings, [key]: on } });
      void store.settings.save(JSON.stringify(now.settings)).catch(() => {});
      if (key === 'notifications' || key === 'botCalls') {
        deps.schedule(now.bot.world().reminders);
        if (on) void askToNotify().catch(() => {});
      }
    },
    /** One of Sarvam's as its mind. It answers, uses the apps, and decides what goes to a computer. */
    think: (brain: string) => choose({ brain }),
    /** The model or coding agent on a computer that does the coding work it hands over. `null`: whatever is on. */
    workWith: (worker: Choice | null) => choose({ worker }),

    ring: (ringing: Carried | null) => set({ ringing }),

    /** While the app is open. What comes back stops it. */
    awake() {
      const run = () => {
        void shareKey().catch(() => {});
        void now.bot.tick().catch(() => {});
      };
      run();
      const timer = setInterval(run, TICK_MS);
      return () => {
        clearInterval(timer);
        void now.bot.save().catch(() => {});
      };
    },
  };
}
export type Engine = Awaited<ReturnType<typeof start>>;

let made: Promise<Engine> | null = null;
/** One for the whole app: two would write over each other's files. */
export const engine = (): Promise<Engine> => {
  made ??= start().catch((error: unknown) => {
    made = null;
    throw error;
  });
  return made;
};
