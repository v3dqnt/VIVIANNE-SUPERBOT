import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import type { Approval, CallApproval, JobApproval } from '../client/types';
import { argRows, destructive, plain, press, type Press, type Step, timeLeft, toolTitle } from '../logic/approvals';
import { draftOf } from '../logic/cards/drafts';
import { slugOf, WORK } from '../core/apps';
import type { Say } from '../logic/jobs';
import { DraftCard } from './cards/DraftCard';
import { feel } from './feel';
import { HoldButton } from './HoldButton';
import { Icon } from './Icon';
import { Button, Field, T, usePalette } from './kit';
import { useApp, useWorld } from './state';

type Answered = (said: string) => void;

const PROBLEM = {
  failed: 'Your answer did not arrive. The question is still open, so try again.',
  unknown: 'Could not check whether your answer arrived. It counts only once, so you can try again.',
};

export function ApprovalCard({ approval, onAnswered }: { approval: Approval; onAnswered: Answered }) {
  return approval.kind === 'job' ? <JobCard approval={approval} onAnswered={onAnswered} /> : <Call approval={approval} onAnswered={onAnswered} />;
}

/** What speaks to people is shown as they would read it, and any other call as what it is. */
function Call({ approval, onAnswered }: { approval: CallApproval; onAnswered: Answered }) {
  const messages = useWorld((w) => w.threads.find((t) => t.id === w.current)?.messages);
  const draft = useMemo(() => draftOf(slugOf(approval.tool), approval.args, messages?.flatMap((m) => m.cards ?? [])), [approval, messages]);
  return draft ? <DraftCard approval={approval} draft={draft} onAnswered={onAnswered} /> : <CallCard approval={approval} onAnswered={onAnswered} />;
}

/** What a job may do for the rest of it, in words. The engine groups a coding agent's requests under one heading. */
const forTheJob = (always: string) => (always === 'everything it asks' ? 'everything it asks' : `every “${plain(always)}”`);

/** A question from a running job. The whole command is shown, since that is what a yes allows. */
function JobCard({ approval, onAnswered }: { approval: JobApproval; onAnswered: Answered }) {
  const palette = usePalette();
  const { decide, settings } = useApp();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const { ask } = approval;

  async function on(say: Say) {
    setSending(true);
    setProblem('');
    const outcome = await decide(approval.id, say);
    if (outcome === 'counted') {
      feel('done');
      onAnswered(say === 'refuse' ? 'Refused.' : say === 'always' ? `Allowed ${forTheJob(ask.always)} for this job.` : 'Allowed once.');
    } else if (outcome === 'closed') {
      onAnswered('That question is no longer open.');
    } else {
      setSending(false);
      setProblem(PROBLEM[outcome]);
    }
  }

  return (
    <Animated.View
      exiting={FadeOut.duration(180)}
      layout={LinearTransition.duration(240)}
      style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 16 }}
    >
      <View style={{ gap: 4 }}>
        <T type="heading">May it do this?</T>
        <T type="small" tone="muted">
          On {approval.where} · waits 10 minutes
        </T>
      </View>
      <T numberOfLines={3}>For: {plain(approval.for)}</T>
      <View style={{ backgroundColor: palette.recess, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
        <T type="code" selectable>
          {plain(ask.title)}
        </T>
        {!!ask.detail && !ask.title.endsWith(ask.detail) && (
          <T type="code" selectable tone="muted">
            {plain(ask.detail)}
          </T>
        )}
      </View>
      {!!problem && (
        <T type="small" tone="warning" accessibilityLiveRegion="assertive">
          {problem}
        </T>
      )}
      {sending ? (
        <T tone="muted">Sending your answer…</T>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Refuse" style={{ flex: 1 }} onPress={() => void on('refuse')} />
            <Button label="Allow once" kind="primary" disabled={!settings.approve} style={{ flex: 1 }} onPress={() => void on('allow')} />
          </View>
          {!!ask.always && settings.approve && (
            <View style={{ flexDirection: 'row' }}>
              <HoldButton label={`allow ${forTheJob(ask.always)} in this job`} onHeld={() => void on('always')} />
            </View>
          )}
        </View>
      )}
      {!settings.approve && !sending && (
        <T type="small" tone="muted">
          Allowing from this phone is off. Turn it on in Settings. You can always refuse.
        </T>
      )}
    </Animated.View>
  );
}

function CallCard({ approval, onAnswered }: { approval: CallApproval; onAnswered: Answered }) {
  const palette = usePalette();
  const { bot, settings } = useApp();
  const [step, setStep] = useState<Step>('asking');
  const [problem, setProblem] = useState('');
  // `null`: they are not writing a comment.
  const [comment, setComment] = useState<string | null>(null);
  const [shownAt] = useState(Date.now);
  // Read by the next tap before React has redrawn.
  const current = useRef<Step>('asking');
  const risky = destructive(approval.tool, approval.args);
  const { what, where } = toolTitle(approval.tool);

  function go(to: Step) {
    current.current = to;
    setStep(to);
  }

  async function on(event: Press) {
    const from = current.current;
    const to = press(from, event, {
      destructive: risky,
      askedAt: approval.askedAt,
      now: Date.now(),
      mayApprove: settings.approve,
    });
    if (to === from) return;
    go(to);
    setProblem('');
    if (to !== 'allowed' && to !== 'refused') return;
    const id = Number(approval.id);
    try {
      if (to === 'allowed') await bot.approve(id);
      else bot.refuse(id);
      feel('done');
      onAnswered(`${to === 'allowed' ? 'Allowed' : 'Refused'}: ${what}`);
    } catch (error) {
      go('asking');
      setProblem(error instanceof Error ? error.message : 'Your answer did not count. Try again.');
    }
  }

  function send() {
    if (!comment?.trim()) return;
    try {
      bot.revise(Number(approval.id), comment.trim());
      onAnswered(`Commented on: ${what}`);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Your comment did not arrive. Try again.');
    }
  }

  return (
    <Animated.View
      exiting={FadeOut.duration(180)}
      layout={LinearTransition.duration(240)}
      style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 16 }}
    >
      <View style={{ gap: 4 }}>
        <T type="heading">{what}</T>
        <T type="small" tone="muted">
          {where ? `${where} · ` : ''}
          {timeLeft(approval.askedAt, shownAt) ?? 'Expired'}
        </T>
      </View>

      {!!approval.why && <T>{plain(approval.why)}</T>}

      <View style={{ backgroundColor: palette.recess, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6 }}>
        <T type="code" selectable style={{ paddingVertical: 8 }}>
          {plain(approval.tool)}
        </T>
        {argRows(approval.args).map(([name, value], i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: palette.hairline }}>
            <T type="code" tone="subtle" style={{ width: 72 }}>
              {name}
            </T>
            <T type="code" selectable style={{ flex: 1, minWidth: 0 }}>
              {value}
            </T>
          </View>
        ))}
      </View>

      {risky && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="alert" size={18} color={palette.danger} />
          <T type="small" tone="danger" style={{ flex: 1 }}>
            This may not be undoable.
          </T>
        </View>
      )}
      {!!problem && (
        <T type="small" tone="warning" accessibilityLiveRegion="assertive">
          {problem}
        </T>
      )}

      {step === 'asking' && approval.tool !== WORK && comment !== null && (
        <View style={{ gap: 10 }}>
          <Field accessibilityLabel="Your comment" placeholder="What should change" multiline maxLength={2_000} value={comment} onChangeText={setComment} style={{ maxHeight: 140 }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Go back" style={{ flex: 1 }} onPress={() => setComment(null)} />
            <Button label="Send comment" kind="primary" disabled={!comment.trim()} style={{ flex: 1 }} onPress={send} />
          </View>
        </View>
      )}
      {step === 'asking' && comment === null && approval.tool !== WORK && <Button label="Comment" onPress={() => setComment('')} />}
      {step === 'asking' && comment === null && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Refuse" style={{ flex: 1 }} onPress={() => void on('refuse')} />
          <Button
            label={risky ? 'Allow…' : 'Allow once'}
            kind={risky ? 'danger' : 'primary'}
            disabled={!settings.approve}
            style={{ flex: 1 }}
            onPress={() => void on('allow')}
          />
        </View>
      )}
      {step === 'confirming' && (
        <Animated.View entering={FadeIn.duration(180)} style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Go back" style={{ flex: 1 }} onPress={() => void on('cancel')} />
          <HoldButton label="allow once" disabled={!settings.approve} onHeld={() => void on('confirm')} />
        </Animated.View>
      )}
      {(step === 'allowed' || step === 'refused') && <T tone="muted">Sending your answer…</T>}
      {step === 'expired' && <T tone="warning">This question has expired. Nothing was run.</T>}
      {!settings.approve && (step === 'asking' || step === 'confirming') && (
        <T type="small" tone="muted">
          Allowing from this phone is off. Turn it on in Settings. You can always refuse.
        </T>
      )}
    </Animated.View>
  );
}
