import { setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useReducer, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, ZoomIn } from 'react-native-reanimated';

import type { Assistant } from '../core/assistant';
import type { Sarvam } from '../core/sarvam';
import { idle, next, WAIT_MS } from '../logic/call';
import { ears } from '../logic/ears';
import type { ShardState } from '../logic/shards';
import { length } from '../logic/when';
import { hush, mayListen, RECORDING, ring, say } from '../phone/sound';
import { directed } from '../ui/direction';
import { feel } from '../ui/feel';
import { Button, Round, Screen, T, usePalette } from '../ui/kit';
import { Shards } from '../ui/Shards';
import { useApp } from '../ui/state';

type Doing = 'listening' | 'muted' | 'thinking' | 'speaking';
const SHARDS: Record<Doing, ShardState> = { listening: 'resting', muted: 'resting', thinking: 'thinking', speaking: 'writing' };
const SAID: Record<Doing, string> = { listening: 'Listening…', muted: 'You are muted', thinking: 'Thinking…', speaking: 'Tap to interrupt' };
const LISTEN_MS = 100;
const SILENT_MS = 20_000;
const HELLO = 'Hi, I am here.';
const MOMENT = 'Hi, one moment.';
/** Longer than this nobody waits in silence after picking up. */
const PATIENCE_MS = 700;
type Opening = { requested?: boolean; thread: string; body: string; /** What to say, while it is being found out. */ words?: Promise<string | null> };

/** A dark screen pauses the app, and with it the call. */
function Awake() {
  useKeepAwake();
  return null;
}

function Clock() {
  const [from] = useState(Date.now);
  const [now, setNow] = useState(from);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, []);
  return (
    <T type="strong" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
      {length(now - from)}
    </T>
  );
}

type Talk = { bot: Assistant; sarvam: Sarvam; language: string; first: Opening | null; muted: boolean; doing: Doing | null; setDoing(to: Doing | null): void; onStart(): void; onBroken(why: string): void };

/** Records until they stop talking, thinks, answers aloud, and listens again. It ends when it leaves the screen. */
function Talking({ bot, sarvam, language, first, muted, doing, setDoing, onStart, onBroken }: Talk) {
  const palette = usePalette();
  const recorder = useAudioRecorder(RECORDING);
  const [heard, setHeard] = useState('');
  const mute = useRef(muted);
  useEffect(() => {
    mute.current = muted;
  }, [muted]);
  // Only what the call began with counts.
  const [begun] = useState({ bot, sarvam, language, first, onStart, onBroken });

  useEffect(() => {
    let over = false;
    const { bot: on, sarvam: mind, language: wanted, first: opening, onStart: start, onBroken: broken } = begun;

    async function listen(): Promise<{ uri: string; ms: number } | null> {
      // Muted, the microphone is off, and not only left unheard.
      if (mute.current) setDoing('muted');
      while (mute.current && !over) await new Promise((done) => setTimeout(done, LISTEN_MS));
      if (over) return null;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (over) {
        await recorder.stop().catch(() => {});
        return null;
      }
      recorder.record();
      setDoing('listening');
      const from = Date.now();
      const ear = ears();
      let silent = false;
      while (!over && !silent) {
        await new Promise((done) => setTimeout(done, LISTEN_MS));
        if (over || ear.hear(recorder.getStatus().metering ?? -160, Date.now())) break;
        // What was said before muting is answered.
        if (mute.current && ear.spoke()) break;
        silent = !ear.spoke() && (mute.current || Date.now() - from >= SILENT_MS);
      }
      await recorder.stop().catch(() => {});
      // Nobody has spoken: what is sent later need not begin with all that silence.
      if (silent) return listen();
      return !over && recorder.uri ? { uri: recorder.uri, ms: Date.now() - from } : null;
    }

    async function run() {
      // Only an explicitly requested callback can enter a specialist DM.
      await on.openCall(opening?.thread, opening?.requested === true);
      if (over) return;
      const world = on.world();
      const chosenVoice = (world.keptBots.find((b) => b.thread === world.current) ?? world.primeStyle)?.voice;
      start();
      let words = opening?.body ?? HELLO;
      if (opening?.words) {
        const found = opening.words.catch(() => null);
        const soon = await Promise.race([found.then(() => true), new Promise<false>((done) => setTimeout(() => done(false), PATIENCE_MS))]);
        if (!soon && !over) {
          setDoing('speaking');
          await say(mind, MOMENT, { wanted, voice: chosenVoice }).catch(() => {});
          if (!over) setDoing('thinking');
        }
        words = (await found) ?? words;
        if (over) return;
      }
      setHeard(opening ? words : '');
      setDoing('speaking');
      // Without its voice for a moment, it can still listen.
      await say(mind, words, { wanted, voice: chosenVoice }).catch(() => {});
      while (!over) {
        const voice = await listen();
        if (!voice) return;
        setDoing('thinking');
        const reply = await on.send({ text: '', voice, aloud: true });
        if (over) return;
        if (!reply || typeof reply !== 'object') return broken('The call broke off.');
        setHeard(reply.text);
        // What went wrong is read, not said: often it was only a noise.
        if (reply.failed) continue;
        setDoing('speaking');
        await say(mind, reply.text, { wanted, known: 'language' in reply ? reply.language : undefined, voice: chosenVoice }).catch(() => {});
      }
    }
    run().catch((error: unknown) => over || broken(error instanceof Error ? error.message : 'The call broke off.'));

    return () => {
      over = true;
      hush();
      setDoing(null);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    };
  }, [begun, recorder, setDoing]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={doing === 'speaking' ? 'Interrupt' : (doing && SAID[doing]) || 'Connecting'}
      onPress={() => doing === 'speaking' && hush()}
      style={{ alignItems: 'center', gap: 12, minHeight: 48, justifyContent: 'center' }}
    >
      <T tone="muted" accessibilityLiveRegion="polite">
        {doing ? SAID[doing] : 'Connecting…'}
      </T>
      {!!heard && (
        <T numberOfLines={4} style={{ textAlign: 'center', color: palette.ink }}>
          {directed(heard).mark + heard}
        </T>
      )}
    </Pressable>
  );
}

export default function CallScreen() {
  const { bot, sarvam, settings, engine, ringing } = useApp();
  const palette = usePalette();
  const { width, height } = useWindowDimensions();
  const [call, on] = useReducer(next, idle);
  const [doing, setDoing] = useState<Doing | null>(null);
  const [muted, setMuted] = useState(false);
  const [problem, setProblem] = useState('');
  const [opening, setOpening] = useState<Opening | null>(null);

  // It is taken once: coming back to this screen later does not ring again.
  const taken = useRef<object | null>(null);
  useEffect(() => {
    if (!ringing || taken.current === ringing) return;
    taken.current = ringing;
    // It gets ready while it rings.
    setOpening({ ...ringing, ...(ringing.reminder ? { words: bot.arrive(ringing.reminder) } : {}) });
    on('ring');
    engine.ring(null);
  }, [ringing, engine, bot]);

  useEffect(() => {
    if (call.at !== 'incoming' && call.at !== 'connecting') return;
    if (call.at === 'incoming') feel('warn');
    const buzz = call.at === 'incoming' ? setInterval(() => feel('warn'), 1500) : undefined;
    const quiet = call.at === 'incoming' ? ring() : undefined;
    const timer = setTimeout(() => on('timeout'), WAIT_MS);
    return () => {
      clearTimeout(timer);
      clearInterval(buzz);
      quiet?.();
    };
  }, [call.at]);
  // Nobody listens in while the app is not in front. Android's own question about the microphone is no leaving.
  const asking = useRef(false);
  useEffect(() => {
    const watch = AppState.addEventListener('change', (to) => to === 'background' && !asking.current && on('hangup'));
    return () => watch.remove();
  }, []);

  const cannot = !sarvam ? 'Add your Sarvam key in Settings first.' : !settings.microphone ? 'Turn on Microphone in Settings to talk.' : '';
  /** Why they cannot talk now, or nothing. */
  const hindered = async () => {
    if (cannot) return cannot;
    asking.current = true;
    const may = await mayListen().catch(() => false);
    asking.current = false;
    return may ? '' : 'The microphone is not allowed.';
  };
  const dial = async () => {
    feel('tap');
    const why = await hindered();
    setProblem(why);
    if (why) return;
    setOpening(null);
    on('dial');
  };
  const answer = async () => {
    const why = await hindered();
    setProblem(why);
    on(why ? 'decline' : 'answer');
  };

  const talking = call.at === 'connecting' || call.at === 'active';
  useEffect(() => {
    engine.setCalling(talking);
    return () => {
      engine.setCalling(false);
      setMuted(false);
    };
  }, [engine, talking]);
  const free = call.at === 'idle' || call.at === 'ended';
  const caller = (opening?.requested && bot.world().keptBots.find((b) => b.thread === opening.thread)?.name) || 'Prime';
  const said = { idle: 'Prime', incoming: caller + ' is calling', connecting: caller, active: caller, ended: call.at === 'ended' ? `Call ended: ${call.why}` : '' }[call.at];
  const size = Math.min(width * 0.82, height * 0.42, Math.max(96, height - 510), 420);
  return (
    <Screen>
      {!free && <Awake />}
      <View style={{ alignItems: 'flex-end', padding: 12 }}>
        <Round label="Close" icon="close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 24, paddingHorizontal: 24 }}>
        <Animated.View entering={ZoomIn.duration(420).easing(Easing.bezier(0.23, 1, 0.32, 1).factory())}>
          <Shards state={call.at === 'incoming' ? 'waiting' : talking && doing ? SHARDS[doing] : 'resting'} size={size} />
        </Animated.View>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <T type="title" style={{ textAlign: 'center' }} accessibilityLiveRegion="assertive">
            {said}
          </T>
          {call.at === 'active' && <Clock />}
          {call.at === 'incoming' && opening && (
            <T tone="muted" style={{ textAlign: 'center' }}>
              {opening.body}
            </T>
          )}
          {talking && sarvam && (
            <Talking
              bot={bot}
              sarvam={sarvam}
              language={settings.language}
              first={opening}
              muted={muted}
              doing={doing}
              setDoing={setDoing}
              onStart={() => on('connected')}
              onBroken={(why) => {
                setProblem(why);
                on('broken');
                on('hangup');
              }}
            />
          )}
          {!!(problem || (free && cannot)) && (
            <T type="small" tone="warning" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>
              {problem || cannot}
            </T>
          )}
        </View>
      </ScrollView>
      <Animated.View key={free ? 'free' : call.at === 'incoming' ? 'ringing' : 'busy'} entering={FadeIn.duration(180)} style={{ minHeight: 176, justifyContent: 'center', padding: 24, gap: 12 }}>
        {free && <Button label="Call" icon="phone" kind="primary" disabled={!!cannot} onPress={dial} />}
        {!free && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: talking ? 40 : 72 }}>
            {talking && (
              <Round
                label="Mute"
                accessibilityRole="switch"
                accessibilityState={{ checked: muted }}
                icon={muted ? 'micOff' : 'mic'}
                size={76}
                fill={muted ? palette.ink : palette.surface2}
                color={muted ? palette.canvas : palette.ink}
                onPress={() => {
                  feel('tap');
                  setMuted(!muted);
                }}
              />
            )}
            <Round
              label={call.at === 'incoming' ? 'Decline' : 'Hang up'}
              icon="phone"
              turn={135}
              size={76}
              fill={palette.danger}
              color={palette.canvas}
              onPress={() => on(call.at === 'incoming' ? 'decline' : 'hangup')}
            />
            {call.at === 'incoming' && <Round label="Answer" icon="phone" size={76} fill={palette.success} color={palette.canvas} onPress={answer} />}
          </View>
        )}
      </Animated.View>
    </Screen>
  );
}
