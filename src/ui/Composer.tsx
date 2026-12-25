import { AudioModule, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { FileToSend, VoiceNote } from '../client/types';
import type { Said } from '../core/turns';
import { sizeOf, tooMuch, whoRuns } from '../logic/jobs';
import { voiceRecording, type VoiceState } from '../logic/voiceNote';
import { length } from '../logic/when';
import { hush, RECORDING, say } from '../phone/sound';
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
        Recording. {how}
      </T>
    </Animated.View>
  );
}

/** The conversation of a computer's that is on the screen, if it is one. */
const useHome = () => useWorld((w) => w.threads.find((t) => t.id === w.current)?.desktop);

/** Where the next message goes. It opens the picker. */
function ModelChip() {
  const palette = usePalette();
  const { models, sarvam, machines, service } = useApp();
  const home = useHome();
  const direct = !home && models.direct;
  const worker = home ? { seat: home.seat, model: home.model, name: home.folder ? `${home.folder}, on ${home.name}` : `On ${home.name}` } : models.worker;
  const place = direct && worker && machines.data ? whoRuns(machines.data, worker) : null;
  const on = !home || !machines.data || !!machines.data.find((m) => m.id === home.worker)?.live;
  const name = (home || direct) && worker ? worker.name : `Superbot, on ${models.brain}`;
  const where =
    home ? (on ? 'It goes on there, where it left off' : `${home.name} is off. Open Vivianne there to go on`)
    : !direct ? (sarvam ? 'Hands coding work to your computer' : 'Needs your Sarvam key')
    : !service ? 'Sign in first'
    : !place ? 'Straight to your computer'
    : place.at === 'computer' ? `Straight to ${place.name}`
    : place.at === 'cloud' ? 'In the cloud, your computer is off or does not have it'
    : place.why;
  const off = home ? !on : direct ? !service || place?.at === 'nobody' : !sarvam;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Model: ${name}. ${where}`}
      onPress={() => router.push(home ? '/computer' : direct && !service ? '/sign-in' : '/model')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 10, borderRadius: 16, opacity: pressed ? 0.7 : 1 })}
    >
      {(home || direct) && worker ? (
        <Mark seat={worker.seat} id={worker.seat === 'harness' ? worker.model : worker.seat} name={worker.name} size={28} />
      ) : (
        <Mark seat="sarvam" id="sarvam" name="Sarvam" size={28} />
      )}
      <View style={{ flex: 1 }}>
        <T type="small" numberOfLines={1}>
          {name}
        </T>
        <T type="label" tone={off ? 'warning' : 'muted'} numberOfLines={2}>
          {where}
        </T>
      </View>
      <Icon name="down" size={18} color={palette.subtle} />
    </Pressable>
  );
}

function Attached({ files, onRemove }: { files: FileToSend[]; onRemove: (file: FileToSend) => void }) {
  const palette = usePalette();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 4 }} keyboardShouldPersistTaps="handled">
      {files.map((file, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, borderRadius: 16, backgroundColor: palette.surface2 }}>
          <Icon name="file" size={18} color={palette.muted} />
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
  const { bot, settings, sarvam, models, service } = useApp();
  const home = useHome();
  const tapToRecord = useAccessibilityFlag('screenReader');
  const recorder = useAudioRecorder(RECORDING);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<FileToSend[]>([]);
  const [state, setState] = useState<VoiceState>('idle');
  const [problem, setProblem] = useState('');

  const by = models.direct ? (models.worker ?? undefined) : undefined;

  /** Hands it over. The reply, and what goes wrong, show in the conversation. */
  async function send(said: Said) {
    hush();
    const done = await bot.send(said, by);
    if (!done || typeof done !== 'object') return;
    AccessibilityInfo.announceForAccessibility(`Superbot: ${done.text}`);
    // Spoken to, it answers aloud, if they are still here.
    if (said.voice && !done.failed && sarvam && AppState.currentState === 'active') await say(sarvam, done.text, 'language' in done ? done.language : undefined).catch(() => {});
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
          if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) return false;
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
    if (models.direct && !service) return 'Sign in first, or choose a Sarvam model.';
    if (!models.direct && !sarvam) return 'Add your Sarvam key in Settings first. It is what I think with.';
    return '';
  };

  function submit() {
    const cannot = missing();
    if (cannot) return setProblem(cannot);
    if (!text.trim() && !files.length) return;
    feel('tap');
    setProblem('');
    void send({ text: text.trim() || 'Look at this.', ...(files.length ? { files } : {}) });
    setText('');
    setFiles([]);
  }

  function record() {
    setProblem('');
    const cannot = missing() || (sarvam ? '' : 'Add your Sarvam key in Settings first. It is what I hear with.');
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
      <ModelChip />
      {!!files.length && <Attached files={files} onRemove={(file) => setFiles(files.filter((f) => f !== file))} />}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', borderRadius: 30, padding: 6, backgroundColor: palette.surface1 }}>
        {!recording && <Round label="Attach files" icon="plus" fill="transparent" onPress={() => void attach()} />}
        {recording ? (
          <Recording how={tapToRecord ? 'Tap to finish.' : 'Release to send.'} />
        ) : (
          <TextInput
            accessibilityLabel="Message to Superbot"
            placeholder="Ask or tell me anything"
            placeholderTextColor={palette.subtle}
            selectionColor={palette.muted}
            value={text}
            onChangeText={(to) => {
              setText(to);
              setProblem('');
            }}
            multiline
            style={[TYPE.body, { flex: 1, minHeight: 48, maxHeight: 160, paddingHorizontal: 6, paddingVertical: 12, color: palette.ink }]}
          />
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
  );
}
