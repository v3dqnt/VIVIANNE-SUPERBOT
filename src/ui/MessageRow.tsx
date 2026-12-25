import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { memo, useCallback, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import type { ChatFile, Message, VoiceNote } from '../client/types';
import type { ChatStore } from '../logic/chatStore';
import { sizeOf } from '../logic/jobs';
import { languageOf } from '../logic/language';
import { parts } from '../logic/parts';
import { clock, day, length } from '../logic/when';
import { hush, say } from '../phone/sound';
import { openFile, saveFile } from './files';
import { Icon } from './Icon';
import { Button, Round, T, usePalette } from './kit';
import { useApp } from './state';

/** Messages this far apart get the time between them. */
const GAP_MS = 60 * 60_000;

function Voice({ note }: { note: VoiceNote }) {
  const palette = usePalette();
  const player = useAudioPlayer(note.uri);
  const { playing, currentTime } = useAudioPlayerStatus(player);
  const total = Math.max(1, note.ms);
  const at = Math.min(total, currentTime * 1000);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}>
      <Round
        label={playing ? 'Pause voice note' : `Play voice note, ${Math.round(note.ms / 1000)} s`}
        icon={playing ? 'pause' : 'play'}
        fill={palette.ink}
        color={palette.canvas}
        onPress={() => {
          if (playing) return player.pause();
          if (at >= total - 150) void player.seekTo(0);
          player.play();
        }}
      />
      <View style={{ width: 120, height: 4, borderRadius: 2, backgroundColor: palette.surface3, overflow: 'hidden' }}>
        <View style={{ width: `${(at / total) * 100}%`, height: 4, backgroundColor: palette.ink }} />
      </View>
      <T type="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
        {length(playing || at > 0 ? at : note.ms)}
      </T>
    </View>
  );
}

/** A file in the chat. A finished one is fetched when it is opened or saved. */
function FileCard({ file }: { file: ChatFile }) {
  const palette = usePalette();
  const { service } = useApp();
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const { job } = file;

  async function get(then: typeof openFile, otherwise: string) {
    if (!job) return;
    if (!service) return setSaid('Sign in to fetch this file.');
    setBusy(true);
    setSaid('');
    try {
      if (!(await then(file.name, await service.computers.fetchFile(job, file)))) setSaid(otherwise);
    } catch (error) {
      setSaid(error instanceof Error ? error.message : 'This file could not be fetched.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ borderRadius: 18, padding: job ? 14 : 10, gap: 12, backgroundColor: job ? palette.surface1 : palette.surface3 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="file" size={20} color={palette.muted} />
        <View style={{ flexShrink: 1 }}>
          <T type={job ? 'strong' : 'small'} numberOfLines={2}>
            {file.name}
          </T>
          <T type="label" tone="muted" accessibilityLiveRegion="polite">
            {busy ? 'Fetching…' : sizeOf(file.size)}
          </T>
        </View>
      </View>
      {job && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Open" disabled={busy} style={{ flex: 1 }} onPress={() => void get(openFile, 'No app here opens this kind of file. Save it instead.')} />
          <Button label="Save" disabled={busy} style={{ flex: 1 }} onPress={() => void get(saveFile, '')} />
        </View>
      )}
      {!!said && (
        <T type="small" tone="warning" accessibilityLiveRegion="polite">
          {said}
        </T>
      )}
    </View>
  );
}

/** What it did on the way: the last step while it works, all of them when asked for. */
function Steps({ steps, streaming }: { steps: NonNullable<Message['steps']>; streaming?: boolean }) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const last = steps.at(-1);
  if (!last) return null;
  const shown = open ? steps : streaming ? [last] : [];
  return (
    <View style={{ gap: 6, paddingBottom: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={10}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 }}
      >
        <T type="small" tone="muted">
          {steps.length === 1 ? '1 step' : `${steps.length} steps`}
        </T>
        <Icon name="down" size={16} color={palette.subtle} turn={open ? 180 : 0} />
      </Pressable>
      {shown.map((step, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ paddingTop: 2 }}>
            <Icon name={step.failed ? 'failed' : 'check'} size={16} color={step.failed ? palette.warning : palette.subtle} />
          </View>
          <T type="small" tone="muted" style={{ flex: 1 }}>
            {step.text}
            {step.failed ? ' (did not work)' : ''}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Where a running job is, and the way to stop it. */
function Doing({ message }: { message: Message }) {
  const { bot } = useApp();
  const [said, setSaid] = useState('');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 }}>
      <T type="small" tone="muted" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        {said || `${message.doing}…`}
      </T>
      {!said && (
        <Round
          label="Stop"
          icon="stop"
          onPress={() => {
            setSaid('Stopping…');
            bot.stop(message.id).catch(() => {
              setSaid('');
              void AccessibilityInfo.announceForAccessibility('Could not reach the service to stop it. Try again.');
            });
          }}
        />
      )}
    </View>
  );
}

/** Bulbul says it. */
function Listen({ message }: { message: Message }) {
  const { sarvam } = useApp();
  const palette = usePalette();
  const [state, setState] = useState<'' | 'saying' | 'problem'>('');
  if (!sarvam) return null;
  async function press() {
    if (state === 'saying') return hush();
    setState('saying');
    const said = await say(sarvam!, message.text, message.aloud && languageOf(message.text) === 'en-IN' ? message.aloud : undefined).catch(() => false);
    setState(said ? '' : 'problem');
  }
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={10}
      onPress={() => void press()}
      style={({ pressed }) => ({ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, minHeight: 32, paddingTop: 4, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={state === 'saying' ? 'stop' : 'voice'} size={16} color={palette.subtle} />
      <T type="label" tone={state === 'problem' ? 'warning' : 'subtle'}>
        {state === 'saying' ? 'Stop' : state === 'problem' ? 'Could not say it. Try again.' : 'Listen'}
      </T>
    </Pressable>
  );
}

/** What the bot says, with its code set apart. Never a link, never a button. */
function Words({ text }: { text: string }) {
  const palette = usePalette();
  return (
    <View accessible accessibilityLabel={`Bot: ${text}`} style={{ gap: 10 }}>
      {parts(text).map((p, i) =>
        'code' in p ? (
          <ScrollView key={i} horizontal showsHorizontalScrollIndicator={false} style={{ borderRadius: 14, backgroundColor: palette.surface1 }} contentContainerStyle={{ padding: 12 }}>
            <T type="code" selectable>
              {p.code}
            </T>
          </ScrollView>
        ) : (
          <T key={i} selectable>
            {p.spans.map((s, n) => (s.as ? <T key={n} type={s.as}>{s.text}</T> : s.text))}
          </T>
        ),
      )}
    </View>
  );
}

/** One message. It redraws only when its own message changes. */
export const MessageRow = memo(function MessageRow({ store, id }: { store: ChatStore; id: string }) {
  const palette = usePalette();
  const subscribe = useCallback((run: () => void) => store.subscribe(id, run), [store, id]);
  const message = useSyncExternalStore(subscribe, () => store.get(id), () => store.get(id));
  const [now] = useState(Date.now);
  if (!message) return null;
  const mine = message.from === 'you';
  const before = store.before(id);
  // Only a message sent just now arrives; one scrolled back to is simply there.
  const arriving = now - message.at < 400 ? FadeInDown.duration(240) : undefined;
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: before?.from === message.from ? 6 : 16 }}>
      {(!before || message.at - before.at > GAP_MS) && (
        <T type="label" tone="subtle" style={{ textAlign: 'center', paddingTop: 8, paddingBottom: 16 }}>
          {day(message.at, now)}, {clock(message.at)}
        </T>
      )}
      <Animated.View
        key={id}
        entering={arriving}
        style={
          mine
            ? {
                alignSelf: 'flex-end',
                maxWidth: '84%',
                backgroundColor: palette.surface2,
                borderRadius: 22,
                borderBottomRightRadius: 8,
                paddingHorizontal: 16,
                paddingVertical: 10,
              }
            : { paddingRight: message.files?.length ? 0 : 24 }
        }
      >
        {!!message.steps?.length && <Steps steps={message.steps} streaming={message.streaming} />}
        {!!message.title && (
          <T type="small" tone="muted" style={{ paddingBottom: 4 }}>
            On {message.on ?? 'your computer'}: {message.title}
          </T>
        )}
        {message.voice && <Voice note={message.voice} />}
        {message.voice && !message.text ? null : message.doing && !message.text ? null : !mine && !message.failed && message.text ? (
          <Words text={message.text} />
        ) : (
          <T
            selectable
            tone={message.failed ? 'warning' : message.text ? 'ink' : 'subtle'}
            accessibilityLabel={`${mine ? 'You' : 'Bot'}: ${message.text || 'thinking'}`}
          >
            {message.text || (message.streaming ? 'Thinking…' : 'No reply.')}
          </T>
        )}
        {!!message.files?.length && (
          <View style={{ gap: 8, paddingTop: 10, paddingBottom: 4 }}>
            {message.files.map((file) => (
              <FileCard key={file.index} file={file} />
            ))}
          </View>
        )}
        {message.streaming && message.doing && <Doing message={message} />}
        {!mine && !message.streaming && !message.failed && !!message.text && <Listen message={message} />}
      </Animated.View>
    </View>
  );
});
