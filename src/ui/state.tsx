import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { createContext, type ReactNode, use, useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { hubAddress, hubClient, hubSignIn } from '../client/hub';
import { sampleClient } from '../client/sample';
import type { Approval, Client, Tell, ToSend } from '../client/types';
import { answer, type Outcome } from '../logic/answer';
import { chatStore, type ChatStore } from '../logic/chatStore';
import { type Choice, type Machine, readChoice, type Say } from '../logic/jobs';
import { OFF, readSettings, type Settings } from '../logic/settings';
import { REDIRECT, type SignInFlow, signInFlow } from '../logic/signIn';
import { forgetToken, loadChoice, loadSettings, loadToken, pairing, saveChoice, saveSettings, saveToken } from './storage';

/** `data` is `null` until it first arrives; `failed` says the last try did not work. */
export type Loaded<T> = { data: T | null; failed: boolean };
type Activity = Awaited<ReturnType<Client['activity']>>;

type State = {
  client: Client;
  /** Whether this phone holds a sign-in. What it is for may still fail to load. */
  signedIn: boolean;
  /** `null` when no service address is set. */
  signIn: SignInFlow | null;
  chat: ChatStore;
  /** `false`: it never left this phone, so what was written is worth keeping. */
  send(what: ToSend): Promise<boolean>;
  newChat(): void;
  /** The computers and cloud machines that do jobs. */
  machines: Loaded<Machine[]>;
  /** Whether this phone has their code; `null` until that is known. */
  paired: boolean | null;
  pair(code: string | null): Promise<void>;
  /** The model the next message goes to. */
  choice: Choice | null;
  choose(choice: Choice): void;
  settings: Settings;
  setSetting(key: keyof Settings, value: boolean): void;
  activity: Loaded<Activity>;
  approvals: Loaded<Approval[]>;
  refresh(): Promise<void>;
  decide(id: string, say: Say): Promise<Outcome>;
};

const Context = createContext<State | null>(null);

export function useApp(): State {
  const state = use(Context);
  if (!state) throw new Error('useApp outside AppProvider');
  return state;
}

let made = 0;
const newId = () => `m${++made}`;

/** Everything the app starts with. `swap` replaces the client when the person signs in or out; the sample data stays. */
async function start(swap: (client: Client) => void) {
  const base = hubAddress(process.env.EXPO_PUBLIC_HUB_URL);
  const sample = sampleClient();
  let current: Client = sample;

  function connect(at: string, token: string | null) {
    const client: Client = hubClient({
      base: at,
      token,
      phone: {
        sha256: (bytes) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes),
        uuid: Crypto.randomUUID,
        code: pairing,
      },
      sample,
      async onSignedOut() {
        // A late refusal of an earlier sign-in must not end the one that replaced it.
        if (current !== client) return;
        swap((current = connect(at, null)));
        await forgetToken();
      },
    });
    return client;
  }

  let signIn: SignInFlow | null = null;
  if (base) {
    current = connect(base, await loadToken().catch(() => null));
    signIn = signInFlow({
      ...hubSignIn(base),
      async open(url) {
        const back = await WebBrowser.openAuthSessionAsync(url, REDIRECT);
        return back.type === 'success' ? back.url : null;
      },
      random: Crypto.getRandomBytes,
      sha256: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text, { encoding: Crypto.CryptoEncoding.BASE64 }),
      async signedIn(token) {
        await saveToken(token);
        swap((current = connect(base, token)));
      },
    });
  }
  const [settings, choice] = await Promise.all([
    loadSettings().then(readSettings, () => ({ ...OFF })),
    loadChoice().then(readChoice, () => null),
  ]);
  return { client: current, signIn, chat: chatStore([]), settings, choice };
}

const keep = <T,>(data: T | null) => (was: Loaded<T>): Loaded<T> => (data ? { data, failed: false } : { ...was, failed: true });

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState<Awaited<ReturnType<typeof start>> | null>(null);
  const [activity, setActivity] = useState<Loaded<Activity>>({ data: null, failed: false });
  const [approvals, setApprovals] = useState<Loaded<Approval[]>>({ data: null, failed: false });
  const [machines, setMachines] = useState<Loaded<Machine[]>>({ data: null, failed: false });
  const [paired, setPaired] = useState<boolean | null>(null);
  const client = ready?.client;
  const chat = ready?.chat;

  const refresh = useCallback(async () => {
    if (!client) return;
    await Promise.all([
      client.activity().catch(() => null).then((data) => setActivity(keep(data))),
      client.approvals().catch(() => null).then((data) => setApprovals(keep(data))),
      client.machines().catch(() => null).then((data) => setMachines(keep(data))),
      client.paired().catch(() => null).then(setPaired),
    ]);
  }, [client]);

  /** Shows a reply while it is made, and looks again at the rest whenever it gets somewhere else. */
  const show = useCallback(
    async (store: ChatStore, id: string, run: (tell: Tell) => Promise<void>) => {
      let doing: string | undefined;
      let went = true;
      try {
        await run((now) => {
          store.patch(id, now);
          if (!('doing' in now) || now.doing === doing) return;
          doing = now.doing;
          void refresh();
        });
        store.finish(id);
        AccessibilityInfo.announceForAccessibility(`Bot: ${store.get(id)?.text ?? ''}`);
      } catch (error) {
        const why = error instanceof Error ? error.message : 'Something went wrong.';
        went = !!store.get(id)?.job;
        store.finish(id, went ? why : `Not sent: ${why}`);
      }
      void refresh();
      return went;
    },
    [refresh],
  );

  // Another client is another person, or nobody: nothing of the one before stays on the screen.
  useEffect(() => {
    if (!client || !chat) return;
    let gone = false;
    chat.reset([]);
    void client.history().then(
      (said) => {
        // A message sent before this arrived started a conversation of its own.
        if (gone || chat.ids().length) return;
        chat.reset(said);
        for (const m of said) if (m.streaming && m.job) void show(chat, m.id, (tell) => client.follow(m.job!, tell));
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [client, chat, show]);

  useEffect(() => void start((client) => setReady((now) => now && { ...now, client })).then(setReady), []);
  useEffect(() => void refresh(), [refresh]);
  if (!ready || !client || !chat) return null;

  const value: State = {
    client,
    signedIn: client.live.has('account'),
    signIn: ready.signIn,
    chat,
    settings: ready.settings,
    activity,
    approvals,
    machines,
    paired,
    async pair(code) {
      await (code ? client.pair(code) : client.unpair());
      setPaired(!!code);
    },
    choice: ready.choice,
    choose(choice) {
      setReady((now) => now && { ...now, choice });
      void saveChoice(JSON.stringify(choice)).catch(() => {});
    },
    newChat() {
      client.newChat();
      chat.reset([]);
    },
    refresh,
    setSetting(key, on) {
      setReady((now) => {
        if (!now) return now;
        const settings = { ...now.settings, [key]: on };
        void saveSettings(JSON.stringify(settings)).catch(() => {});
        return { ...now, settings };
      });
    },
    async decide(id, say) {
      const { outcome, open } = await answer(client, id, say);
      if (open) setApprovals({ data: open, failed: false });
      else if (outcome === 'counted') setApprovals((was) => ({ ...was, data: was.data?.filter((a) => a.id !== id) ?? null }));
      void client.activity().then((data) => setActivity(keep(data)), () => {});
      return outcome;
    },
    async send(what) {
      const at = Date.now();
      const said = 'voice' in what ? { text: '', voice: what.voice } : { text: what.text, files: what.files?.map((f, index) => ({ name: f.name, size: f.size, sha256: '', index })) };
      chat.add({ id: newId(), from: 'you', at, ...said });
      const id = newId();
      chat.add({ id, from: 'bot', at, text: '', streaming: true });
      const went = await show(chat, id, (tell) => client.send(what, tell));
      if (went && 'files' in what) for (const file of what.files ?? []) file.forget?.();
      return went;
    },
  };
  return <Context value={value}>{children}</Context>;
}
