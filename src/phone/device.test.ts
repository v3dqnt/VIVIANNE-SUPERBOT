import { ed25519 } from '@noble/curves/ed25519';

let mockKept: string | null = null;
jest.mock('./storage', () => ({ store: { device: { load: async () => mockKept, save: async (text: string) => void (mockKept = text) } } }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => crypto.randomUUID(),
  // A window on a larger buffer, as a native one may be.
  getRandomBytes: (n: number) => crypto.getRandomValues(new Uint8Array(1024)).subarray(100, 100 + n),
}));

// eslint-disable-next-line import/first -- after what it is made of is replaced
import { signer } from './device';

const bytes = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));

test('a phone stays the same one, signs what others can check, and is another once forgotten', async () => {
  const me = await signer();
  const again = await signer();
  expect([again.id, again.key]).toEqual([me.id, me.key]);
  expect(me.key).toMatch(/^[0-9a-f]{64}$/);
  expect(ed25519.verify(bytes(again.sign('ভালো')), new TextEncoder().encode('ভালো'), bytes(me.key))).toBe(true);
  mockKept = null;
  const other = await signer();
  expect(other.id).not.toBe(me.id);
  expect(other.key).not.toBe(me.key);
});
