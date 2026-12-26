import { getClerkInstance } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';

import type { Session } from '../logic/devices';

/** Public by design: it only says which Clerk application the sign-in page belongs to. */
export const CLERK_KEY = /^pk_(test|live)_/.test(process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '') ? process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY! : null;
export { tokenCache };


/** Clerk outside React as well: the background task has no screen. */
async function clerk() {
  if (!CLERK_KEY) return null;
  const instance = getClerkInstance({ publishableKey: CLERK_KEY, tokenCache });
  if (!instance?.loaded) await instance?.load();
  return instance;
}

/** A short proof of who is signed in, or `null` when nobody is. */
export async function clerkToken(): Promise<string | null> {
  return (await (await clerk())?.session?.getToken()) ?? null;
}

export async function clerkSignOut(): Promise<void> {
  await (await clerk())?.signOut();
}

/** Where else this account is signed in. */
export async function clerkDevices(): Promise<Session[]> {
  const instance = await clerk();
  // Not known is not the same as none: what was shown before stays.
  if (!instance?.user) throw new Error('Clerk has nobody to ask about.');
  const all = await instance.user.getSessions();
  return all
    .filter((s) => s.status === 'active')
    .map(({ id, latestActivity: a, lastActiveAt }) => ({
      id,
      here: id === instance?.session?.id,
      // An app has no browser: what is told of it is the name of the library that called.
      name: (!/okhttp|cfnetwork/i.test(a.browserName ?? '') && [a.browserName, a.deviceType].filter(Boolean).join(' on ')) || (a.isMobile || a.browserName ? 'The app on a phone' : 'A computer'),
      where: [a.city, a.country].filter(Boolean).join(', '),
      at: lastActiveAt.getTime(),
    }))
    .sort((a, b) => Number(b.here) - Number(a.here) || b.at - a.at);
}

/** What signing in with Vivianne's own form tells of a person. `null` for one who signed in through the browser. */
export async function clerkPerson(): Promise<{ email: string | null; picture: string | null } | null> {
  const user = (await clerk())?.user;
  return user ? { email: user.primaryEmailAddress?.emailAddress ?? null, picture: user.hasImage && user.imageUrl.startsWith('https://') ? user.imageUrl : null } : null;
}
