import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { CallApproval } from '../../client/types';
import type { Spot } from '../../logic/jobs';
import { type Handover, movedTo, named, type Picks, spotOn, THINKING } from '../../logic/start';
import { Button, T } from '../kit';
import { useApp, useWorld } from '../state';
import { StartCard } from './StartCard';

/** The start card for coding work that waits for the person: what it is, and what to offer first. */
export function WorkCard({ approval }: { approval: CallApproval }) {
  const { bot, settings, models, machines, refresh } = useApp();
  const last = useWorld((w) => w.picks);
  const threads = useWorld((w) => w.threads);
  const said = (name: string) => (typeof approval.args[name] === 'string' ? (approval.args[name] as string) : '');
  // Set when it was already sent to a chosen place once.
  const spot = approval.args.spot as Spot | undefined;
  const into = said('thread') ? threads.find((t) => t.id === said('thread')) : undefined;

  // Picked on the card when the conversation's own computer is gone.
  const [instead, setInstead] = useState<string>();

  // What the computers can do may have changed since they were last looked at.
  useEffect(() => void refresh(), [refresh]);

  // A model they named comes first, then the one the conversation is on, then what they picked last. The mode is only ever theirs.
  const asked = said('model') ? named(machines.data ?? [], said('model')) : null;
  const theirs = into?.desktop && { seat: into.desktop.seat, model: into.desktop.model, name: into.desktop.model };
  const choice = (asked && 'choice' in asked ? asked.choice : null) ?? theirs ?? last?.choice ?? models.worker;
  const level = THINKING.find((t) => t.id === said('thinking'))?.id ?? last?.thinking;
  const first: Picks | null = choice ? { choice, mode: last?.mode ?? 'auto', ...(level ? { thinking: level } : {}) } : null;

  let work: Handover = {
    id: approval.id,
    title: said('title') || 'Work',
    task: said('task'),
    worker: into?.desktop?.worker ?? (said('worker') || null),
    project: into?.desktop?.folder || spot?.name || said('project') || null,
    thread: into?.title || spot?.title || null,
    needs: said('thread') ? ['switch_model'] : spot ? ['project', ...(spot.thread ? ['switch_model'] : [])] : ['find'],
  };
  const old = into?.desktop;
  const others = old ? movedTo(machines.data ?? [], old.worker) : [];
  const to = others.find((m) => m.id === instead);
  if (old && to) work = { ...work, worker: to.id, thread: null, needs: spotOn(to, old.folder) ? ['project'] : ['find'] };
  const card = <StartCard work={work} machines={machines.data} first={first} may={settings.approve} onStart={(picks) => bot.approve(Number(approval.id), picks, to?.id)} onNotNow={() => bot.refuse(Number(approval.id))} />;
  if (!others.length) return card;
  return (
    <View style={{ gap: 8 }}>
      <T tone="warning" accessibilityLiveRegion="polite">
        {to ? `This will start as a new conversation on ${to.name}. The old one stays as it is.` : `The computer this conversation was on is no longer on your account. Pick one to start it as a new conversation${old?.folder ? ` in ${old.folder}` : ''}.`}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {others.map((m) => (
          <Button key={m.id} label={m.name} kind={m.id === to?.id ? 'primary' : 'secondary'} onPress={() => setInstead(m.id)} />
        ))}
      </View>
      {card}
    </View>
  );
}
