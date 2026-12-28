import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import type { Account } from '../client/types';
import { clerkPerson } from '../phone/clerk';
import type { Service } from '../phone/engine';
import { Icon } from './Icon';
import { Button, T, usePalette } from './kit';
import { useApp } from './state';

const FACE = 76;
const BANNER = 116;

type Loaded = { of: Service; account: Account | null; own: Awaited<ReturnType<typeof clerkPerson>> };

/** A picture of theirs, or nothing when it cannot be had: what stands behind it is meant to be seen then. */
function Theirs({ uri, label }: { uri: string; label?: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? null : <Image source={{ uri }} resizeMode="cover" accessible={!!label} accessibilityLabel={label} onError={() => setFailed(true)} style={{ position: 'absolute', width: '100%', height: '100%' }} />;
}

/** Whose account it is, as their profile on the website and the computer shows them. */
export function Profile() {
  const palette = usePalette();
  const { person, service, stale } = useApp();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let here = true;
    if (service) void Promise.all([service.hub.account().catch(() => null), clerkPerson().catch(() => null)]).then(([account, own]) => here && setLoaded({ of: service, account, own }));
    return () => {
      here = false;
    };
  }, [service]);

  if (!person) {
    return (
      <View style={{ borderRadius: 24, padding: 20, gap: 16, backgroundColor: palette.surface1 }}>
        <View style={{ gap: 4 }}>
          <T type="heading">Sign in to Vivianne</T>
          <T type="small" tone="muted">
            Your conversations, memory and apps follow you to this phone.
          </T>
        </View>
        <Button label="Sign in" kind="primary" onPress={() => router.push('/sign-in')} />
      </View>
    );
  }
  const now = loaded?.of === service ? loaded : null;
  const account = now?.account;
  const name = account?.name ?? person.name ?? 'Signed in';
  const picture = account?.picture ?? now?.own?.picture;
  const trouble = stale ? 'Sign in again to keep syncing.' : now && !account ? 'Your account could not be reached. Changes are sent later.' : '';
  return (
    <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: palette.surface1 }}>
      <View style={{ height: BANNER, backgroundColor: palette.surface3 }}>{account?.banner && <Theirs key={account.banner} uri={account.banner} />}</View>
      <View style={{ paddingHorizontal: 20, paddingBottom: 20, marginTop: -FACE / 2, gap: 12 }}>
        <View style={{ width: FACE + 8, height: FACE + 8, marginLeft: -4, borderRadius: FACE, padding: 4, backgroundColor: palette.surface1 }}>
          <View style={{ flex: 1, borderRadius: FACE / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface2 }}>
            {person.name ? (
              <T type="title" tone="muted" allowFontScaling={false} aria-hidden>
                {[...name][0]!.toUpperCase()}
              </T>
            ) : (
              <Icon name="user" size={32} color={palette.muted} />
            )}
            {picture && <Theirs key={picture} uri={picture} label="Your picture" />}
          </View>
        </View>
        <View style={{ gap: 2 }}>
          <T type="heading" numberOfLines={2}>
            {name}
          </T>
          {now ? (
            !!now.own?.email && (
              <T type="small" tone="muted" numberOfLines={1} selectable>
                {now.own.email}
              </T>
            )
          ) : (
            <View accessibilityLabel="Loading your account" style={{ width: 168, height: 12, marginVertical: 4, borderRadius: 6, backgroundColor: palette.surface3 }} />
          )}
        </View>
        <T type="small" tone="muted">Hub requests · {now ? account?.requests ?? 'Unavailable' : 'Loading…'}</T>
        {!!account?.bio.trim() && <T numberOfLines={6}>{account.bio.trim()}</T>}
        {!!trouble && (
          <T type="small" tone="warning" accessibilityLiveRegion="polite">
            {trouble}
          </T>
        )}
        {stale && <Button label="Sign in again" kind="primary" onPress={() => router.push('/sign-in')} />}
      </View>
    </View>
  );
}
