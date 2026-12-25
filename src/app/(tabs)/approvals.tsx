import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { type ReactNode, useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import type { Question, Work } from '../../core/world';
import { plain } from '../../logic/approvals';
import { ApprovalCard } from '../../ui/ApprovalCard';
import { AboveKeyboard, ago, Button, Field, Problem, Row, Screen, Section, T, Title, usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { Shards } from '../../ui/Shards';
import { useApp, useNeeds } from '../../ui/state';

function Card({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return (
    <Animated.View exiting={FadeOut.duration(180)} layout={LinearTransition.duration(240)} style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 16 }}>
      {children}
    </Animated.View>
  );
}

function Connect({ question }: { question: Extract<Question, { kind: 'connect' }> }) {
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
    <Card>
      <T type="heading">{plain(question.text)}</T>
      <T tone="muted">You sign in on its own page. Composio keeps the connection, and I never see your password.</T>
      {!!problem && <T tone="warning">{problem}</T>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Not now" style={{ flex: 1 }} onPress={() => bot.dismiss(question.id)} />
        <Button label="Connect" kind="primary" style={{ flex: 1 }} onPress={() => void open()} />
      </View>
    </Card>
  );
}

function Ask({ question }: { question: Question }) {
  const { bot } = useApp();
  const [text, setText] = useState('');
  function answer() {
    void bot.answer(question.id, text.trim());
    void bot.open(question.thread).catch(() => {});
    router.navigate('/');
  }
  return (
    <Card>
      <View style={{ gap: 4 }}>
        <T type="heading">{plain(question.text)}</T>
        <T type="small" tone="muted">
          Asked {ago(question.at)}
        </T>
      </View>
      <Field accessibilityLabel="Your answer" placeholder="Your answer" value={text} onChangeText={setText} multiline />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Not now" style={{ flex: 1 }} onPress={() => bot.dismiss(question.id)} />
        <Button label="Answer" kind="primary" disabled={!text.trim()} style={{ flex: 1 }} onPress={answer} />
      </View>
    </Card>
  );
}

function Finished({ works }: { works: Work[] }) {
  const { bot } = useApp();
  return (
    <Animated.View exiting={FadeOut.duration(180)} layout={LinearTransition.duration(240)} style={{ gap: 10 }}>
      <Section title="Finished">
        {works.map((w) => (
          <Row
            key={w.id}
            icon={w.state === 'done' ? 'done' : 'failed'}
            title={plain(w.title)}
            detail={`${w.state === 'done' ? 'Done' : 'Did not work'}, ${ago(w.at)}`}
            tone={w.state === 'done' ? 'success' : 'danger'}
            onPress={() => {
              void bot.open(w.thread).catch(() => {});
              router.navigate('/');
            }}
          />
        ))}
      </Section>
      <Button label="I have seen these" onPress={bot.looked} />
    </Animated.View>
  );
}

/** What ended while they were away, what it wants to know, and the little that needs a yes. */
export default function NeedsYou() {
  const { asks, refresh } = useApp();
  const { finished, questions, calls, jobs, count } = useNeeds();
  const [said, setSaid] = useState('');
  useWhileOpen(refresh);
  // Coming back starts over: no old message, and no card left one step from being allowed.
  const [visit, setVisit] = useState(0);
  useFocusEffect(
    useCallback(
      () => () => {
        setSaid('');
        setVisit((n) => n + 1);
      },
      [],
    ),
  );
  return (
    <Screen>
      <Title>Needs you</Title>
      <AboveKeyboard>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 12, paddingBottom: 24, gap: 16 }}>
          {!!said && (
            <T type="strong" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 8 }}>
              {said}
            </T>
          )}
          {asks.failed && <Problem what="Could not check what your computer asks." onRetry={() => void refresh()} />}
          {[...jobs, ...calls].map((approval) => (
            <ApprovalCard key={`${visit}-${approval.kind}-${approval.id}`} approval={approval} onAnswered={setSaid} />
          ))}
          {questions.map((q) => (q.kind === 'connect' ? <Connect key={q.id} question={q} /> : <Ask key={q.id} question={q} />))}
          {!!finished.length && <Finished works={finished} />}
          {!count && !asks.failed && (
            <Animated.View entering={FadeIn.duration(300)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32, paddingBottom: 48 }}>
              <Shards state="resting" size={132} />
              <View style={{ height: 16 }} />
              <T type="heading">Nothing needs you</T>
              <T tone="muted" style={{ textAlign: 'center' }}>
                What I finish and what I have to ask you will be here.
              </T>
            </Animated.View>
          )}
        </ScrollView>
      </AboveKeyboard>
    </Screen>
  );
}
