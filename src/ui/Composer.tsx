import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { FileToSend } from '../client/types';
import { sizeOf, tooMuch, whoRuns } from '../logic/jobs';
import { voiceRecording, type VoiceState } from '../logic/voiceNote';
import { length } from '../logic/when';
import { feel } from './feel';
import { pickFiles } from './files';
import { Icon } from './Icon';
import { Round, T, TYPE, useAccessibilityFlag, usePalette } from './kit';
import { Mark } from './Mark';
import { useApp } from './state';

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

/** The model the next message goes to, and who will do it. It opens the picker. */
function ModelChip() {
  const palette = usePalette();
  const { choice, machines, paired } = useApp();
  const place = choice && machines.data ? whoRuns(machines.data, choice) : null;
  const where =
    paired === false ? 'Connect your computer first'
    : !choice ? 'From your keys and coding agents'
    : !place ? ''
    : place.at === 'computer' ? `On ${place.name}`
    : place.at === 'cloud' ? 'In the cloud, your computer is off or does not have it'
    : place.why;
  const off = paired === false || place?.at === 'nobody';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Model: ${choice?.name ?? 'none chosen'}. ${where}`}
      onPress={() => router.push(paired === false ? '/computer' : '/model')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 10, borderRadius: 16, opacity: pressed ? 0.7 : 1 })}
    >
      {choice && <Mark seat={choice.seat} id={choice.seat === 'harness' ? choice.model : choice.seat} name={choice.name} size={28} />}
      <View style={{ flex: 1 }}>
        <T type="small" numberOfLines={1}>
          {choice?.name ?? 'Choose a model'}
        </T>
        {!!where && (
          <T type="label" tone={off ? 'warning' : 'muted'} numberOfLines={2}>
            {where}
          </T>
        )}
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
  const { send, settings, client, choice, paired } = useApp();
  const live = client.live.has('chat');
  const tapToRecord = useAccessibilityFlag('screenReader');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<FileToSend[]>([]);
  const [state, setState] = useState<VoiceState>('idle');
  const [problem, setProblem] = useState('');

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
      { state: setState, problem: setProblem, note: (note) => void send({ voice: note }) },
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
    if (!live) return setProblem('Sign in to send files to your computer.');
    try {
      const all = [...files, ...(await pickFiles())];
      const much = tooMuch(all);
      if (much) setProblem(much);
      else setFiles(all);
    } catch {
      setProblem('Those files could not be read.');
    }
  }

  function submit() {
    if (live && paired === false) return setProblem('Connect this phone to your computer first.');
    if (live && !choice) return setProblem('Choose a model first.');
    if (!text.trim()) return setProblem('Say what to do with it.');
    feel('tap');
    setProblem('');
    const [was, had] = [text, files];
    void send({ text: was.trim(), ...(had.length ? { files: had } : {}), ...(choice ? { choice } : {}) }).then((went) => {
      if (went) return;
      // Back where it was, unless something new has been written.
      setText((now) => now || was);
      setFiles((now) => (now.length ? now : had));
    });
    setText('');
    setFiles([]);
  }

  function record() {
    setProblem('');
    if (live) return setProblem('Voice notes cannot go to your computer yet. Write it instead.');
    if (!settings.microphone) setProblem('Turn on Microphone in Settings to record.');
    else void voice.press();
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
      {live && <ModelChip />}
      {!!files.length && <Attached files={files} onRemove={(file) => setFiles(files.filter((f) => f !== file))} />}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', borderRadius: 30, padding: 6, backgroundColor: palette.surface1 }}>
        {!recording && <Round label="Attach files" icon="plus" fill="transparent" onPress={() => void attach()} />}
        {recording ? (
          <Recording how={tapToRecord ? 'Tap to finish.' : 'Release to send.'} />
        ) : (
          <TextInput
            accessibilityLabel="Message to your bot"
            placeholder="Message your bot"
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
