import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import type { CallApproval } from '../../client/types';
import { argRows, OPEN_MS, plain } from '../../logic/approvals';
import type { Draft } from '../../logic/cards/drafts';
import { appName } from '../../logic/cards/names';
import { feel } from '../feel';
import { Button, Field, T, usePalette } from '../kit';
import { AppMark } from '../Mark';
import { useApp } from '../state';
import { Chip } from './Chip';

const WISHES = ['Shorter', 'Friendlier', 'More formal'];
/** Longer than this it is folded, and says so. */
const LONG = 700;

function Line({ name, value }: { name: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <T type="small" tone="muted" style={{ width: 56 }}>
        {name}
      </T>
      <T type="small" selectable style={{ flex: 1, fontFamily: 'GeneralSans-Regular' }}>
        {value}
      </T>
    </View>
  );
}

/** What it wrote to somebody, as they will get it. Nothing goes out before Send, and all that would go is on it. */
export function DraftCard({ approval, draft, onAnswered }: { approval: CallApproval; draft: Draft; onAnswered: (said: string) => void }) {
  const palette = usePalette();
  const { bot, settings } = useApp();
  const [state, setState] = useState<'reading' | 'revising' | 'sending'>('reading');
  const [wish, setWish] = useState('');
  const [whole, setWhole] = useState(draft.body.length <= LONG);
  const [problem, setProblem] = useState('');
  const rest = useMemo(() => argRows(Object.fromEntries(draft.rest)), [draft.rest]);
  const id = Number(approval.id);
  const app = appName(draft.app);
  const about = draft.about;

  async function send() {
    if (state === 'sending') return;
    if (Date.now() - approval.askedAt > OPEN_MS) return setProblem('This draft is more than a day old and was not sent. Ask for it again.');
    setState('sending');
    setProblem('');
    try {
      await bot.approve(id);
      feel('done');
      onAnswered('Sent.');
    } catch (error) {
      setState('reading');
      setProblem(error instanceof Error ? error.message : 'It was not sent. Try again.');
    }
  }
  function answer(does: () => void, said: string) {
    try {
      does();
      onAnswered(said);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That did not work. Try again.');
    }
  }
  const revise = (what: string) => what.trim() && answer(() => bot.revise(id, what.trim()), 'Writing it again.');

  return (
    <Animated.View exiting={FadeOut.duration(180)} layout={LinearTransition.duration(240)} style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <AppMark slug={draft.app} name={app} />
        <T type="minor" accessibilityRole="header" style={{ flex: 1 }}>
          {app}
        </T>
        <T type="small" tone="warning">
          Not sent yet
        </T>
      </View>
      {!!approval.why && <T>{plain(approval.why)}</T>}
      <View style={{ gap: 6 }}>
        {!!draft.to.length && <Line name="To" value={draft.to.map(plain).join(', ')} />}
        {!!draft.cc.length && <Line name="Copy" value={draft.cc.map(plain).join(', ')} />}
        {!!draft.bcc.length && <Line name="Hidden" value={draft.bcc.map(plain).join(', ')} />}
        {about && <Line name="About" value={about === 'unknown' ? 'An earlier message that is not on this phone' : [about.title, about.from].filter(Boolean).join(', ')} />}
      </View>
      <View style={{ backgroundColor: palette.recess, borderRadius: 18, padding: 16, gap: 8 }}>
        {!!draft.subject && (
          <T type="strong" selectable>
            {draft.subject}
          </T>
        )}
        {!!draft.body && <T selectable>{whole ? draft.body : `${draft.body.slice(0, LONG).trimEnd()}…`}</T>}
        {!whole && (
          <Pressable accessibilityRole="button" onPress={() => setWhole(true)} style={{ minHeight: 48, justifyContent: 'center' }}>
            <T type="small" style={{ fontFamily: 'GeneralSans-Regular' }}>
              Read all of it
            </T>
          </Pressable>
        )}
      </View>
      {!!draft.rest.length && (
        <View style={{ gap: 6 }}>
          <T type="small" tone="muted">
            Also in it
          </T>
          {rest.map(([name, value], i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
              <T type="code" tone="subtle" style={{ width: 96 }}>
                {name}
              </T>
              <T type="code" selectable style={{ flex: 1, minWidth: 0 }}>
                {value}
              </T>
            </View>
          ))}
        </View>
      )}
      {!!problem && (
        <T type="small" tone="warning" accessibilityLiveRegion="assertive">
          {problem}
        </T>
      )}
      {state === 'sending' ? (
        <T tone="muted" accessibilityLiveRegion="polite">
          Sending…
        </T>
      ) : state === 'revising' ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {WISHES.map((w) => (
              <Chip key={w} label={w} onPress={() => revise(w)} />
            ))}
          </View>
          <Field accessibilityLabel="What should change" placeholder="Or say what should change" multiline maxLength={2_000} value={wish} onChangeText={setWish} style={{ maxHeight: 140 }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Go back" style={{ flex: 1 }} onPress={() => setState('reading')} />
            <Button label="Rewrite" kind="primary" disabled={!wish.trim()} style={{ flex: 1 }} onPress={() => revise(wish)} />
          </View>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Button label="Send" kind="primary" icon="send" disabled={!settings.approve} onPress={() => void send()} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Cancel" style={{ flex: 1 }} onPress={() => answer(() => bot.refuse(id), 'Not sent.')} />
            <Button label="Revise" style={{ flex: 1 }} onPress={() => setState('revising')} />
          </View>
        </View>
      )}
      {!settings.approve && (
        <T type="small" tone="muted">
          Allowing from this phone is off. Turn it on in Settings to send.
        </T>
      )}
    </Animated.View>
  );
}
