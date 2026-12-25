import type { Bytes, Sarvam } from './sarvam';

/** Saaras takes at most 30 seconds at a time. */
const MOST_SECONDS = 28;
const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

/**
 * Cuts a recording into pieces Saaras takes. AAC in ADTS form is a row of small frames, each with its own header and
 * 1024 samples, so it can be cut between any two. Anything else is left whole.
 */
export function pieces(bytes: Bytes, seconds = MOST_SECONDS): Bytes[] {
  const cuts = [0];
  let samples = 0;
  let at = 0;
  while (at + 7 <= bytes.length) {
    if (bytes[at] !== 0xff || (bytes[at + 1]! & 0xf6) !== 0xf0) break;
    const rate = RATES[(bytes[at + 2]! >> 2) & 15];
    const size = ((bytes[at + 3]! & 3) << 11) | (bytes[at + 4]! << 3) | (bytes[at + 5]! >> 5);
    if (!rate || size < 7) break;
    if (samples + 1024 > seconds * rate) {
      cuts.push(at);
      samples = 0;
    }
    samples += 1024 * ((bytes[at + 6]! & 3) + 1);
    at += size;
  }
  if (at === 0) return [bytes];
  return cuts.map((from, i) => bytes.slice(from, cuts[i + 1] ?? bytes.length));
}

/** What was said in a recording of any length, and in which language. */
export async function hearAll(sarvam: Sarvam, bytes: Bytes): Promise<{ text: string; language: string }> {
  const adts = bytes[0] === 0xff;
  const heard = await Promise.all(
    pieces(bytes).map((piece) => sarvam.hear(adts ? { name: 'note.aac', type: 'audio/aac', bytes: piece } : { name: 'note.m4a', type: 'audio/mp4', bytes: piece })),
  );
  return { text: heard.map((h) => h.text).filter(Boolean).join(' '), language: heard.find((h) => h.text)?.language ?? 'en-IN' };
}
