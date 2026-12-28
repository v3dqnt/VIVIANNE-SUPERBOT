import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { plain } from '../../logic/approvals';
import type { Machine } from '../../logic/jobs';
import { doer, fit, type Handover, MODES, optionsOf, type Picks, saysOf, takers, THINKING } from '../../logic/start';
import { feel } from '../feel';
import { Icon } from '../Icon';
import { Button, T, usePalette } from '../kit';
import { Mark } from '../Mark';
import { picks as picked, usePicked } from '../picks';
import { Segments } from './Segments';

/** Longer than this it is folded, and says so. */
const LONG = 140;

type Props = {
  work: Handover;
  /** `null`: not heard of yet. */
  machines: Machine[] | null;
  /** What the person picked last time, or the model they named. */
  first: Picks | null;
  /** Allowing from this phone is on. */
  may: boolean;
  /** Sends it with exactly these picks, after looking again whether they still hold. It throws what to tell the person. */
  onStart: (picks: Picks) => Promise<void>;
  onNotNow: () => void;
};

/** Coding work before it goes to a computer. The person picks the model, the mode and how hard it thinks; the computer finds the place. */
export function StartCard({ work, machines, first, may, onStart, onNotNow }: Props) {
  const palette = usePalette();
  const chosen = usePicked(work.id);
  // Each pick is added to the ones before it: two quick taps must both count.
  const [mine, setMine] = useState<Partial<Pick<Picks, 'mode' | 'thinking'>>>({});
  const [whole, setWhole] = useState(work.task.length <= LONG);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  // Read by a second tap before React has redrawn.
  const gone = useRef(false);

  const { able, why } = takers(machines ?? [], work.worker, work.needs);
  const choice = chosen ?? first?.choice;
  const wanted = choice ? { choice, mode: mine.mode ?? first?.mode ?? 'auto', thinking: mine.thinking ?? first?.thinking } : null;
  const picks = fit(able, wanted);
  const options = picks && optionsOf(able, picks.choice);
  const on = picks ? doer(able, picks.choice) : able.length === 1 ? able[0] : undefined;
  const mark = picks && { seat: picks.choice.seat, id: picks.choice.seat === 'harness' ? picks.choice.model : picks.choice.seat };
  const place = work.project ? [work.project, work.thread && `in “${work.thread}”`, on?.name].filter(Boolean).join(' · ') : `Vivianne finds the project and thread${on ? ` on ${on.name}` : ''}`;

  useEffect(() => () => picked.forget(work.id), [work.id]);

  async function start() {
    if (!picks || gone.current) return;
    gone.current = true;
    setSending(true);
    setProblem('');
    try {
      await onStart(picks);
      feel('done');
    } catch (error) {
      gone.current = false;
      setSending(false);
      setProblem(error instanceof Error ? error.message : 'It was not started. Try again.');
    }
  }

  return (
    <Animated.View exiting={FadeOut.duration(180)} layout={LinearTransition.duration(240)} style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 16, gap: 16 }}>
      <View style={{ gap: 4 }}>
        <T type="heading">{plain(work.title)}</T>
        <T type="small" tone="muted">
          {plain(place)}
        </T>
      </View>
      <View>
        <T selectable tone={whole ? 'ink' : 'muted'}>
          {plain(whole ? work.task : `${work.task.slice(0, LONG).replace(/[\s.,;:]+$/, '')}…`)}
        </T>
        {!whole && (
          <Pressable accessibilityRole="button" onPress={() => setWhole(true)} style={{ minHeight: 48, justifyContent: 'center' }}>
            <T type="small" style={{ fontFamily: 'GeneralSans-Regular' }}>
              Read all of it
            </T>
          </Pressable>
        )}
      </View>

      {!machines ? (
        <T tone="muted">Looking for your computers…</T>
      ) : why ? (
        <T tone="warning" accessibilityLiveRegion="polite">
          {why}
        </T>
      ) : (
        <>
          <View style={{ gap: 6 }}>
            <T type="small" tone="muted">
              Model
            </T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={picks ? `Model: ${picks.choice.name}. Change it.` : 'Choose a model'}
              disabled={sending}
              onPress={() => router.push({ pathname: '/model', params: { task: work.id, ...(work.worker ? { worker: work.worker } : {}), ...(work.needs?.length ? { needs: work.needs.join(',') } : {}) } })}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 12, borderRadius: 16, backgroundColor: palette.recess, opacity: pressed ? 0.7 : 1 })}
            >
              {mark && <Mark seat={mark.seat} id={mark.id} name={picks.choice.name} size={32} />}
              <T type="strong" numberOfLines={2} style={{ flex: 1 }}>
                {picks ? picks.choice.name : 'Choose a model'}
              </T>
              <Icon name="next" size={18} color={palette.subtle} />
            </Pressable>
            {!picks && wanted && (
              <T type="small" tone="warning">
                {wanted.choice.name} cannot do this right now.
              </T>
            )}
          </View>
          {picks && options && (
            <View style={{ gap: 6 }}>
              <Segments name="Mode" all={MODES.filter((m) => options.modes.includes(m.id))} value={picks.mode} onPick={(mode) => setMine((was) => ({ ...was, mode }))} />
              <T type="small" tone="muted" accessibilityLiveRegion="polite">
                {saysOf(picks.mode, picks.choice)}
              </T>
            </View>
          )}
          {picks && options && options.thinking.length > 1 && (
            <Segments name="Thinking" all={THINKING.filter((t) => options.thinking.includes(t.id))} value={picks.thinking ?? null} onPick={(thinking) => setMine((was) => ({ ...was, thinking }))} />
          )}
        </>
      )}

      {!!problem && (
        <T type="small" tone="warning" accessibilityLiveRegion="assertive">
          {problem}
        </T>
      )}
      {sending ? (
        <T tone="muted" accessibilityLiveRegion="polite">
          Starting…
        </T>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Not now" style={{ flex: 1 }} onPress={onNotNow} />
          <Button label="Start" kind="primary" disabled={!picks || !may} style={{ flex: 1 }} onPress={() => void start()} />
        </View>
      )}
      {!may && (
        <T type="small" tone="muted">
          Allowing from this phone is off. Turn it on in Settings to start this.
        </T>
      )}
    </Animated.View>
  );
}
