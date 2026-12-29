import { Mentions } from './Mentions';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router } from 'expo-router';
import { memo, useCallback, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Image, Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import type { ChatFile, Message, VoiceNote } from '../client/types';
import type { ChatStore } from '../logic/chatStore';
import { called } from '../logic/documents/open';
import { sizeOf } from '../logic/jobs';
import { clock, day, length } from '../logic/when';
import { hush, say } from '../phone/sound';
import { directed } from './direction';
import { Cards } from './cards/Cards';
import { Icon, type IconName } from './Icon';
import { Round, T, usePalette } from './kit';
import { Copy, Markdown } from './Markdown';
import { useApp, useWorld } from './state';
import { view } from './viewing';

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

const LOOKS: Record<string, IconName> = { Spreadsheet: 'table', Presentation: 'slides', Archive: 'folder', Picture: 'image', Drawing: 'image', Sound: 'music', Video: 'play', Book: 'memory', Text: 'code' };

/** A file in the chat. It opens here; a finished one is fetched then. A picture that was sent shows itself. */
function FileCard({ file }: { file: ChatFile }) {
  const palette = usePalette();
  const what = called(file.name);
  const [gone, setGone] = useState(false);
  const open = () => view(file);
  const [shape, setShape] = useState(4 / 3);
  if (what === 'Picture' && file.path && !gone) {
    return (
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={file.name} onPress={open} style={({ pressed }) => ({ borderRadius: 18, overflow: 'hidden', opacity: pressed ? 0.85 : 1 })}>
        <Image source={{ uri: file.path }} resizeMode="cover" onLoad={({ nativeEvent: { source } }) => source?.height && setShape(Math.min(2, Math.max(0.7, source.width / source.height)))} onError={() => setGone(true)} style={{ width: shape < 1 ? 180 : 240, aspectRatio: shape, backgroundColor: palette.surface3 }} />
      </Pressable>
    );
  }
  const opens = !!file.job || !!file.path;
  return (
    <Pressable
      accessible
      accessibilityRole={opens ? 'button' : undefined}
      accessibilityLabel={`${file.name}, ${what}, ${sizeOf(file.size)}`}
      disabled={!opens}
      onPress={open}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 240, maxWidth: '100%', borderRadius: 18, padding: 10, paddingRight: 14, backgroundColor: pressed ? palette.surface2 : palette.surface1 })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface3 }}>
        <Icon name={LOOKS[what] ?? 'file'} size={22} color={palette.ink} />
      </View>
      <View style={{ flexShrink: 1, flexGrow: 1 }}>
        <T type="small" numberOfLines={1} ellipsizeMode="middle" style={{ fontFamily: 'GeneralSans-Regular' }}>
          {file.name}
        </T>
        <T type="label" tone="muted">
          {what}, {sizeOf(file.size)}
        </T>
      </View>
      {opens && <Icon name="next" size={18} color={palette.subtle} />}
    </Pressable>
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
  // Work given to a computer or the cloud can be watched as it goes.
  const working = useWorld((w) => w.works.some((x) => x.message === message.id && x.state === 'running'));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 }}>
      <T type="small" tone="muted" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        {said || `${message.doing}…`}
      </T>
      {!said && working && <Round label="Watch it work" icon="eye" onPress={() => router.push({ pathname: '/live', params: { message: message.id } })} />}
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
  const { bot, sarvam, settings } = useApp();
  const palette = usePalette();
  const [state, setState] = useState<'' | 'saying' | 'problem'>('');
  if (!sarvam) return null;
  async function press() {
    if (state === 'saying') return hush();
    setState('saying');
    const world = bot.world();
    const voice = (world.keptBots.find((b) => b.thread === world.current) ?? world.primeStyle)?.voice;
    const said = await say(sarvam!, message.text, { wanted: settings.language, known: message.aloud, voice }).catch(() => false);
    setState(said ? '' : 'problem');
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Round label={state === 'saying' ? 'Stop' : 'Listen'} icon={state === 'saying' ? 'stop' : 'voice'} size={40} hitSlop={4} fill="transparent" color={state === 'saying' ? palette.ink : palette.subtle} onPress={() => void press()} />
      {state === 'problem' && (
        <T type="label" tone="warning" accessibilityLiveRegion="polite">
          Could not say it. Try again.
        </T>
      )}
    </View>
  );
}

/** A reply that waits for a connection: it says so quietly, goes by itself, and can be sent now or not at all. */
function Waiting({ id }: { id: string }) {
  const palette = usePalette();
  const { bot } = useApp();
  const link = { minHeight: 48, justifyContent: 'center' as const, paddingHorizontal: 4 };
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="clock" size={18} color={palette.muted} />
        <T tone="muted" style={{ flexShrink: 1 }}>
          Waiting for a connection. It goes by itself.
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 16, marginLeft: 22 }}>
        <Pressable accessibilityRole="button" onPress={() => void bot.sendWaiting()} style={link}>
          <T type="label" tone="ink">
            Try now
          </T>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => void bot.stop(id)} style={link}>
          <T type="label" tone="muted">
            Don’t send
          </T>
        </Pressable>
      </View>
    </View>
  );
}

/** One message. It redraws only when its own message changes. */
export const MessageRow = memo(function MessageRow({ store, id }: { store: ChatStore; id: string }) {
  const palette = usePalette();
  const subscribe = useCallback((run: () => void) => store.subscribe(id, run), [store, id]);
  const message = useSyncExternalStore(subscribe, () => store.get(id), () => store.get(id));
  const [now] = useState(Date.now);
  // Kept beside the message, not in it: the message's shape is shared with the account.
  const waits = useWorld((w) => w.outbox.some((o) => o.id === id));
  if (!message) return null;
  const mine = message.from === 'you';
  const before = store.before(id);
  // Only a message sent just now arrives; one scrolled back to is simply there.
  const arriving = now - message.at < 400 ? FadeInDown.duration(240) : undefined;
  // What was sent stands above the words, not in their bubble.
  const files = !!message.files?.length && (
    <View style={{ gap: 6, alignItems: mine ? 'flex-end' : 'stretch', ...(mine ? { paddingBottom: 6 } : { paddingTop: 12, paddingBottom: 4 }) }}>
      {message.files.map((file) => (
        <FileCard key={file.index} file={file} />
      ))}
    </View>
  );
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: before?.from === message.from ? 6 : 20 }}>
      {(!before || message.at - before.at > GAP_MS) && (
        <T type="label" tone="subtle" style={{ textAlign: 'center', paddingTop: 8, paddingBottom: 16 }}>
          {day(message.at, now)}, {clock(message.at)}
        </T>
      )}
      {mine && files}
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
            : undefined
        }
      >
        {!!message.steps?.length && <Steps steps={message.steps} streaming={message.streaming} />}
        {!!message.title && (
          <T type="small" tone="muted" style={{ paddingBottom: 4 }}>
            On {message.on ?? 'your computer'}: {message.title}
          </T>
        )}
        {message.voice && <Voice note={message.voice} />}
        {waits && !message.streaming ? <Waiting id={id} /> : message.voice && !message.text ? null : message.doing && !message.text ? null : !mine && !message.failed && message.text ? (
          <Markdown text={message.text} />
        ) : (
          <T
            selectable
            style={directed(message.text).text}
            tone={message.failed ? 'warning' : message.text ? 'ink' : 'subtle'}
            accessibilityLabel={`${mine ? 'You' : 'Bot'}: ${message.text || 'thinking'}`}
          >
            {message.text ? mine && message.text.includes('@') ? <>{directed(message.text).mark}<Mentions text={message.text} /></> : directed(message.text).mark + message.text : message.streaming ? 'Thinking…' : 'No reply.'}
          </T>
        )}
        {!mine && files}
        {!!message.cards?.length && <Cards cards={message.cards} reply={message.text} message={id} />}
        {message.streaming && message.doing && <Doing message={message} />}
        {!mine && !message.streaming && !message.failed && !!message.text && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -11, marginTop: 2 }}>
            <Copy text={message.text} label="Copy" size={40} />
            <Listen message={message} />
          </View>
        )}
      </Animated.View>
    </View>
  );
});
