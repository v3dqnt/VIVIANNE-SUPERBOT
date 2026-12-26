import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { BRAIN, type Brain } from '../core/sarvam';
import { type Choice, pickerRails, type Rail, SARVAM } from '../logic/jobs';
import { modelsFor } from '../logic/start';
import { feel } from '../ui/feel';
import { Icon } from '../ui/Icon';
import { Back, Button, Problem, Screen, T, TYPE, usePalette } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { Mark } from '../ui/Mark';
import { picks, usePicked } from '../ui/picks';
import { useApp } from '../ui/state';

type Row = Rail['models'][number] & { rail: Rail; label: string; twin: boolean };

const DEFAULT: Brain[] = [{ id: BRAIN, name: 'Sarvam 105B', note: '' }];

const same = (a: Choice | null, b: Choice) => a?.seat === b.seat && a.model === b.model && a.sub === b.sub;

/** What a row says: an agent's own models without its name, since the rail says whose they are. */
const labelOf = (rail: Rail, choice: Choice) =>
  !rail.agent ? choice.name : choice.sub === undefined ? 'Default model' : choice.name.slice(rail.name.length + 2);

function Seat({ rail, here, onPress }: { rail: Rail; here: boolean; onPress: () => void }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={rail.name}
      accessibilityState={{ selected: here }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 56,
        height: 56,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: here ? palette.surface3 : pressed ? palette.surface2 : 'transparent',
      })}
    >
      <Mark seat={rail.seat} id={rail.mark} name={rail.name} size={34} />
    </Pressable>
  );
}

function ModelRow({ row, chosen, all, onPress }: { row: Row; chosen: boolean; all: boolean; onPress: () => void }) {
  const palette = usePalette();
  const { place } = row;
  const under = [all && row.rail.name, row.twin && row.id, place.at === 'cloud' && row.rail.seat !== SARVAM && 'In the cloud', place.at === 'nobody' && place.why]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 52,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 16,
        backgroundColor: chosen ? palette.surface2 : pressed ? palette.surface1 : 'transparent',
      })}
    >
      <View style={{ flex: 1 }}>
        <T tone={place.at === 'nobody' ? 'muted' : 'ink'} numberOfLines={2}>
          {row.label}
        </T>
        {!!under && (
          <T type="label" tone={place.at === 'nobody' ? 'warning' : 'subtle'}>
            {under}
          </T>
        )}
      </View>
      {chosen && <Icon name="check" size={20} color={palette.ink} />}
    </Pressable>
  );
}

/** With `task` it picks for that one waiting task, and changes nothing else. The desktop's model picker: a rail of providers and coding agents, the models of one, and a search over all of them. */
export default function ModelPicker() {
  const palette = usePalette();
  const { engine, sarvam, machines, models, service, stale, refresh } = useApp();
  const [brains, setBrains] = useState(DEFAULT);
  useEffect(() => {
    if (sarvam) sarvam.brains().then((all) => all.length && setBrains(all), () => {});
  }, [sarvam]);
  const { brain, worker } = models;
  const { task, worker: at, needs } = useLocalSearchParams<{ task?: string; worker?: string; needs?: string }>();
  const forTask = usePicked(task ?? '');
  const isChosen = (c: Choice) => (task ? !!forTask && same(forTask, c) : c.seat === SARVAM ? c.model === brain : same(worker, c));
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  useWhileOpen(refresh);

  const rails = useMemo(() => (task ? modelsFor(machines.data ?? [], at ?? null, needs?.split(',')) : pickerRails(brains, machines.data ?? [])), [task, at, needs, brains, machines.data]);
  const rail = rails.find((r) => r.key === picked) ?? rails[0];
  const looking = query.trim().toLowerCase();
  const rows = useMemo(() => {
    const found = (looking ? rails : rail ? [rail] : []).flatMap((r) => r.models.map((m) => ({ ...m, rail: r, label: labelOf(r, m.choice), twin: false })));
    const kept = looking ? found.filter((m) => looking.split(/\s+/).every((word) => `${m.choice.name} ${m.id} ${m.rail.name}`.toLowerCase().includes(word))) : found;
    const count = new Map<string, number>();
    for (const m of kept) count.set(m.choice.name, (count.get(m.choice.name) ?? 0) + 1);
    return kept.map((m): Row => ({ ...m, twin: count.get(m.choice.name)! > 1 }));
  }, [rails, rail, looking]);

  return (
    <Screen>
      <Back title={task ? 'Model for this task' : 'Choose a model'} />
      {machines.failed && !stale && <Problem what="Could not look for your computers." onRetry={() => void refresh()} />}
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ width: 72 }}>
            <ScrollView accessibilityRole="tablist" contentContainerStyle={{ alignItems: 'center', gap: 4, paddingBottom: 24 }}>
              {rails.map((r) => (
                <Seat
                  key={r.key}
                  rail={r}
                  here={!looking && r.key === rail?.key}
                  onPress={() => {
                    setPicked(r.key);
                    setQuery('');
                  }}
                />
              ))}
            </ScrollView>
          </View>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: palette.surface1 }}>
              <Icon name="search" size={18} color={palette.subtle} />
              <TextInput
                accessibilityLabel="Search all models"
                placeholder="Search all models"
                placeholderTextColor={palette.subtle}
                selectionColor={palette.muted}
                autoCapitalize="none"
                autoCorrect={false}
                value={query}
                onChangeText={setQuery}
                style={[TYPE.body, { flex: 1, minWidth: 0, minHeight: 48, color: palette.ink }]}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 6 }}>
              <T type="heading" numberOfLines={1} style={{ flex: 1 }}>
                {looking ? 'All matches' : rail?.name}
              </T>
              <T type="small" tone="subtle" style={{ lineHeight: 25 }}>
                {rows.length}
              </T>
            </View>
            {!looking && !task && (
              <T type="small" tone="muted" style={{ paddingHorizontal: 14, paddingBottom: 6 }}>
                {rail?.seat === SARVAM ? 'Answers you and uses your apps' : 'For coding work on your computer'}
              </T>
            )}
            <FlashList
              data={rows}
              extraData={task ? forTask : models}
              keyExtractor={(row) => `${row.rail.key}/${row.choice.model}/${row.choice.sub ?? ''}`}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 32 }}
              ListEmptyComponent={
                <T tone="muted" style={{ paddingHorizontal: 14, paddingTop: 8 }}>
                  No models found.
                </T>
              }
              ListFooterComponent={
                machines.data?.length ? null : (
                  <View style={{ paddingHorizontal: 14, paddingTop: 20, gap: 12 }}>
                    <T type="small" tone="muted">
                      Open Vivianne on your computer to use its models here.
                    </T>
                    {(!service || stale) && <Button label="Sign in" onPress={() => router.push('/sign-in')} />}
                  </View>
                )
              }
              renderItem={({ item }) => (
                <ModelRow
                  row={item}
                  chosen={isChosen(item.choice)}
                  all={!!looking}
                  onPress={() => {
                    // It says why, and stays where it is.
                    if (task && item.place.at === 'nobody') return feel('warn');
                    feel('tap');
                    if (task) picks.set(task, item.choice);
                    else if (item.rail.seat === SARVAM) engine.think(item.choice.model);
                    else engine.workWith(same(worker, item.choice) ? null : item.choice);
                    if (router.canGoBack()) router.back();
                    else router.replace('/');
                  }}
                />
              )}
            />
          </View>
        </View>
    </Screen>
  );
}
