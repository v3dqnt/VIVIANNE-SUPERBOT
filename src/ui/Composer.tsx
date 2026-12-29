import { Mentions } from './Mentions';
import { setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { FileToSend, VoiceNote } from '../client/types';
import { BRAIN } from '../core/sarvam';
import type { Said } from '../core/turns';
import { kindOf } from '../logic/documents/open';
import { sizeOf, tooMuch } from '../logic/jobs';
import { voiceRecording, type VoiceState } from '../logic/voiceNote';
import { length } from '../logic/when';
import { hush, mayListen, RECORDING, say } from '../phone/sound';
import { feel } from './feel';
import { pickFiles } from './files';
import { Icon } from './Icon';
import { Round, T, TYPE, useAccessibilityFlag, usePalette } from './kit';
import { Mark } from './Mark';
import { useApp, useWorld } from './state';

function Recording({ how }: { how: string }) {
  const palette = usePalette();
  const [from] = useState(Date.now);
  const [now, setNow] = useState(from);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, []);
  return (
    <Animated.View entering={FadeIn.duration(150)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingLeft: 12 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: palette.danger }} />
      <T type="strong" style={{ fontVariant: ['tabular-nums'] }}>
        {length(now - from)}
      </T>
      <T type="small" tone="muted" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        {how}
      </T>
    </Animated.View>
  );
}

/** The conversation of a computer's that is on the screen, if it is one. */
const useHome = () => useWorld((w) => w.threads.find((t) => t.id === w.current)?.desktop);

/** Who answers here: the bot, or in a conversation of a computer's the model it is on there. It opens the picker. */
function ModelChip() {
  const palette = usePalette();
  const { models, sarvam, machines } = useApp();
  const home = useHome();
  const on = !home || !machines.data || !!machines.old || !!machines.data.find((m) => m.id === home.worker)?.live;
  const name = home ? (home.folder ? `${home.folder}, on ${home.name}` : `On ${home.name}`) : models.brain === BRAIN ? 'Sarvam 105B' : models.brain;
  const off = home ? !on : !sarvam;
  const where = !off ? '' : home ? `${home.name} is off. Open Vivianne there.` : 'Needs your Sarvam key';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={where ? `Model: ${name}. ${where}` : `Model: ${name}`}
      onPress={() => router.push(home ? '/computer' : '/model')}
      style={({ pressed }) => ({ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 8, borderRadius: 24, opacity: pressed ? 0.7 : 1 })}
    >
      {home ? (
        <Mark seat={home.seat} id={home.seat === 'harness' ? home.model : home.seat} name={name} size={22} />
      ) : (
        <Mark seat="sarvam" id="sarvam" name="Sarvam" size={22} />
      )}
      <T type="small" tone={where ? 'warning' : 'muted'} numberOfLines={where ? 2 : 1} style={{ flexShrink: 1 }}>
        {where || name}
      </T>
      <Icon name="down" size={16} color={palette.subtle} />
    </Pressable>
  );
}

function Attached({ files, onRemove }: { files: FileToSend[]; onRemove: (file: FileToSend) => void }) {
  const palette = usePalette();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 8, paddingTop: 8 }} keyboardShouldPersistTaps="handled">
      {files.map((file, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 8, borderRadius: 16, backgroundColor: palette.surface3 }}>
          {file.path && kindOf(file.name) === 'picture' ? (
            <Image source={{ uri: file.path }} style={{ width: 36, height: 36, borderRadius: 8 }} />
          ) : (
            <Icon name="file" size={20} color={palette.muted} />
          )}
          <View style={{ maxWidth: 160 }}>
            <T type="small" numberOfLines={1}>
              {file.name}
            </T>
            <T type="label" tone="muted">
              {sizeOf(file.size)}
            </T>
          </View>
          <Round label={`Remove ${file.name}`} icon="close" fill="transparent" onPress={() => onRemove(file)} />
        </View>
      ))}
    </ScrollView>
  );
}

export function Composer() {
  const palette = usePalette();
  const { bot, settings, sarvam } = useApp();
  const home = useHome();
  const tapToRecord = useAccessibilityFlag('screenReader');
  const recorder = useAudioRecorder(RECORDING);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState('');
  const team = useWorld((w) => w.keptBots);
  const mention = /(?:^|\s)@([^@\n]*)$/.exec(text);
  const choices = mention && !/\s$/.test(text) ? ['Prime', ...team.map((b) => b.name)].filter((n) => n.toLowerCase().startsWith(mention[1]!.toLowerCase())) : [];
  const [files, setFiles] = useState<FileToSend[]>([]);
  const [state, setState] = useState<VoiceState>('idle');
  const [problem, setProblem] = useState('');

  /** Hands it over. The reply, and what goes wrong, show in the conversation. */
  async function send(said: Said) {
    hush();
    const world = bot.world();
    const voice = (world.keptBots.find((b) => b.thread === world.current) ?? world.primeStyle)?.voice;
    const done = await bot.send(said);
    if (!done || typeof done !== 'object') return;
    AccessibilityInfo.announceForAccessibility(`Superbot: ${done.text}`);
    // Spoken to, it answers aloud, if they are still here.
    if (said.voice && !done.failed && sarvam && AppState.currentState === 'active') await say(sarvam, done.text, { wanted: settings.language, known: 'language' in done ? done.language : undefined, voice }).catch(() => {});
  }
  // The recorder below is made once, so what it recorded is sent from here, with what holds now.
  const [spoken, setSpoken] = useState<VoiceNote | null>(null);
  const sendSpoken = useEffectEvent((note: VoiceNote) => void send({ text: '', voice: note, aloud: true }));
  useEffect(() => {
    if (spoken) sendSpoken(spoken);
  }, [spoken]);

  const [voice] = useState(() =>
    voiceRecording(
      {
        async prepare() {
          if (!(await mayListen())) return false;
          await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
          await recorder.prepareToRecordAsync();
          return true;
        },
        start() {
          recorder.record();
          feel('tap');
        },
        async stop() {
          await recorder.stop();
          await setAudioModeAsync({ allowsRecording: false });
          return recorder.uri;
        },
      },
      { state: setState, problem: setProblem, note: setSpoken },
    ),
  );

  // Leaving the screen or the app throws an unfinished recording away, and what went wrong is old news.
  useFocusEffect(
    useCallback(
      () => () => {
        void voice.cancel();
        setProblem('');
      },
      [voice],
    ),
  );
  useEffect(() => {
    const watch = AppState.addEventListener('change', (to) => {
      if (to === 'background') void voice.cancel();
    });
    return () => watch.remove();
  }, [voice]);

  async function attach() {
    setProblem('');
    try {
      const all = [...files, ...(await pickFiles())];
      const much = tooMuch(all);
      if (much) setProblem(much);
      else setFiles(all);
    } catch {
      setProblem('Those files could not be read.');
    }
  }

  const missing = () => {
    if (home) return '';
    if (!sarvam) return 'Add your Sarvam key in Settings first.';
    return '';
  };

  function submit() {
    const cannot = missing();
    if (cannot) return setProblem(cannot);
    if (!text.trim() && !files.length) return;
    feel('tap');
    setProblem('');
    void send({ text: text.trim() || 'Look at this.', ...(files.length ? { files } : {}) });
    input.current?.clear();
    setText('');
    setFiles([]);
  }

  function record() {
    setProblem('');
    const cannot = missing() || (sarvam ? '' : 'Add your Sarvam key in Settings first.');
    if (cannot) return setProblem(cannot);
    if (!settings.microphone) setProblem('Turn on Microphone in Settings to record.');
    else {
      hush();
      void voice.press();
    }
  }

  const recording = state === 'recording';
  const filled = { fill: palette.ink, color: palette.canvas };
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12, gap: 8 }}>
      {!!problem && (
        <T type="small" tone="warning" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 12 }}>
          {problem}
        </T>
      )}
      {!recording && !!choices.length && (
        <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
          {choices.map((name) => (
            <Pressable accessibilityRole="button" key={name} onPress={() => setText(text.slice(0, text.lastIndexOf('@')) + '@' + name + ' ')}
              style={{ padding: 12, backgroundColor: palette.surface1, borderRadius: 18 }}>
              <T>@{name}</T>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={{ borderRadius: 28, padding: 6, backgroundColor: palette.surface1 }}>
        {!!files.length && <Attached files={files} onRemove={(file) => setFiles(files.filter((f) => f !== file))} />}
        {!recording && (
          <TextInput ref={input}
            accessibilityLabel="Message to Superbot"
            placeholder={team.length ? 'Message or @mention a bot' : 'Message'}
            placeholderTextColor={palette.subtle}
            selectionColor={palette.muted}
            onChangeText={(to) => {
              setText(to);
              setProblem('');
            }}
            multiline
            style={[TYPE.body, { minHeight: 48, maxHeight: 168, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6, color: palette.ink }]}
          >{text ? <Mentions text={text} /> : null}</TextInput>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {recording ? (
            <Recording how={tapToRecord ? 'Tap to finish.' : 'Release to send.'} />
          ) : (
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
              <Round label="Attach files" icon="plus" fill="transparent" color={palette.muted} onPress={() => void attach()} />
              <ModelChip />
            </View>
          )}
          {(text.trim() || files.length) && !recording ? (
            <Round
              label="Send"
              icon="send"
              {...filled}
              onPress={submit}
            />
          ) : tapToRecord ? (
            <Round
              label={recording ? 'Stop recording' : 'Record voice note'}
              icon={recording ? 'check' : 'mic'}
              {...(recording ? filled : { fill: palette.surface3 })}
              onPress={() => (recording ? void voice.release() : record())}
            />
          ) : (
            <Round
              label="Hold to talk"
              accessibilityHint="Hold to record a voice note"
              icon="mic"
              {...(recording ? filled : { fill: palette.surface3 })}
              onPressIn={record}
              onPressOut={() => void voice.release()}
            />
          )}
        </View>
      </View>
    </View>
  );
}
