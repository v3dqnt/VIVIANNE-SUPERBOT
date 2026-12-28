import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { WORK } from '../core/apps';
import type { Question } from '../core/world';
import { plain, toolTitle } from '../logic/approvals';
import { isCode } from '../logic/start';
import { BotReview } from './BotReview';
import { ApprovalCard } from './ApprovalCard';
import { PlaceCard } from './cards/PlaceCard';
import { WorkCard } from './cards/WorkCard';
import { Icon } from './Icon';
import { Button, Round, T, usePalette } from './kit';
import { useApp, useAsks, useWorld } from './state';

function Connect({ question }: { question: Extract<Question, { kind: 'connect' }> }) {
  const palette = usePalette();
  const { bot } = useApp();
  const [problem, setProblem] = useState('');
  async function open() {
    setProblem('');
    try {
      await WebBrowser.openBrowserAsync(question.url);
      await bot.connected();
    } catch {
      setProblem('The page could not be opened. Try again.');
    }
  }
  return (
    <Animated.View exiting={FadeOut.duration(180)} layout={LinearTransition.duration(240)} style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 16 }}>
      <T type="heading">{plain(question.text)}</T>
      <T tone="muted">You sign in on its own page. Your password is never shared with me.</T>
      {!!problem && <T tone="warning">{problem}</T>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Not now" style={{ flex: 1 }} onPress={() => bot.dismiss(question.id)} />
        <Button label="Connect" kind="primary" style={{ flex: 1 }} onPress={() => void open()} />
      </View>
    </Animated.View>
  );
}

/** What this conversation needs a tap for. A question in words is a message like any other, and answered like one. */
export function Asks() {
  const { bot } = useApp();
  const { here } = useAsks();
  const [said, setSaid] = useState('');
  const request = useWorld((w) => w.management?.thread === w.current ? w.management : undefined);
  if (!here.length && !said && !request) return null;
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 16, gap: 12 }}>
      {here.map((a) =>
        a.kind === 'connect' ? <Connect key={a.id} question={a} />
        : a.kind === 'place' ? <PlaceCard key={a.id} title={a.text} spots={a.spots} onPick={(spot) => bot.place(a.id, spot)} onNotNow={() => bot.dismiss(a.id)} />
        // Coding work is not a yes or a no: they pick how it runs.
        : a.kind === 'call' && a.tool === WORK && isCode(a.args) ? <WorkCard key={`work-${a.id}`} approval={a} />
        : a.kind === 'job' || a.kind === 'call' ? <ApprovalCard key={`${a.kind}-${a.id}`} approval={a} onAnswered={setSaid} />
        : null,
      )}
      {request && <BotReview draft={request} onResult={setSaid} />}
      {!!said && !request && !here.length && (
        <T type="small" tone="muted" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 8 }}>
          {said}
        </T>
      )}
    </View>
  );
}

/** A question in another conversation: it leads there. Nothing is allowed from here. */
export function AsksElsewhere() {
  const palette = usePalette();
  const { bot } = useApp();
  const { elsewhere } = useAsks();
  const first = elsewhere[0];
  if (!first) return null;
  const { ask, thread } = first;
  const text =
    ask.kind === 'job' ? plain(ask.ask.title)
    : ask.kind === 'place' ? `Where does this belong: ${plain(ask.text)}`
    : ask.kind === 'call' ? ask.tool === WORK && isCode(ask.args) ? `Choose how to run: ${plain(String(ask.args.title ?? 'this work'))}` : `${toolTitle(ask.tool).what}?`
    : plain(ask.text);
  return (
    <Animated.View entering={FadeIn.duration(200)} style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, marginTop: 8, borderRadius: 18, backgroundColor: palette.surface2, overflow: 'hidden' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`In another conversation: ${text}. Open it.`}
        onPress={() => void bot.open(thread).then(() => router.navigate('/'), () => {})}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 18, paddingVertical: 8, backgroundColor: pressed ? palette.surface3 : 'transparent' })}
      >
        <Icon name="chat" size={20} color={palette.warning} />
        <View style={{ flex: 1 }}>
          <T type="strong" numberOfLines={1}>
            {text}
          </T>
          <T type="small" tone="muted">
            {elsewhere.length > 1 ? `In another conversation, and ${elsewhere.length - 1} more` : 'In another conversation'}
          </T>
        </View>
      </Pressable>
      {(ask.kind === 'asked' || ask.kind === 'curious') && <Round label="Not now" icon="close" fill="transparent" onPress={() => bot.dismiss(ask.id)} />}
    </Animated.View>
  );
}
