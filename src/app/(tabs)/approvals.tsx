import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ApprovalCard } from '../../ui/ApprovalCard';
import { Problem, Screen, T, Title } from '../../ui/kit';
import { Shards } from '../../ui/Shards';
import { useApp } from '../../ui/state';

export default function Approvals() {
  const { approvals, refresh } = useApp();
  const { data, failed } = approvals;
  const [said, setSaid] = useState('');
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
      <Title area="approvals">Needs you</Title>
      {/* At most 50 are ever open, so no virtual list. */}
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 12, paddingBottom: 24, gap: 12 }}>
        {!!said && (
          <T type="strong" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 8 }}>
            {said}
          </T>
        )}
        {failed && <Problem what="Could not load what is waiting for you." onRetry={() => void refresh()} />}
        {data?.map((approval) => (
          <ApprovalCard key={`${visit}-${approval.id}`} approval={approval} onAnswered={setSaid} />
        ))}
        {data?.length === 0 && !failed && (
          <Animated.View
            entering={FadeIn.duration(300)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32, paddingBottom: 48 }}
          >
            <Shards state="resting" size={132} />
            <View style={{ height: 16 }} />
            <T type="heading">Nothing needs you</T>
            <T tone="muted" style={{ textAlign: 'center' }}>
              Your bot asks here before it changes anything.
            </T>
          </Animated.View>
        )}
      </ScrollView>
    </Screen>
  );
}
