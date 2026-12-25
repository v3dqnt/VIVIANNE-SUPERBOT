import { ed25519 } from '@noble/curves/ed25519';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { hex } from '../logic/jobs';
import { store } from './storage';

/**
 * This phone's own signing key, made the first time somebody signed in and forgotten when they sign out. The public half
 * goes to the account, so their computers know which work came from a phone of theirs. The other half never leaves here.
 */
export type Signer = { id: string; name: string; key: string; sign(words: string): string };

const NAME = (Platform.OS === 'android' && [Platform.constants.Brand, Platform.constants.Model].filter(Boolean).join(' ')) || 'Phone';
const unhex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (b) => parseInt(b, 16));

/** A copy first: the bytes may be a window on a larger buffer. */
const raw = (bytes: Uint8Array) => hex(Uint8Array.from(bytes).buffer);

export async function signer(): Promise<Signer> {
  let [id, seed] = ((await store.device.load()) ?? '').split(' ');
  if (!id || seed?.length !== 64) {
    id = Crypto.randomUUID();
    seed = raw(Crypto.getRandomBytes(32));
    await store.device.save(`${id} ${seed}`);
  }
  const secret = unhex(seed);
  return {
    id,
    name: NAME,
    key: raw(ed25519.getPublicKey(secret)),
    sign: (words) => raw(ed25519.sign(new TextEncoder().encode(words), secret)),
  };
}
