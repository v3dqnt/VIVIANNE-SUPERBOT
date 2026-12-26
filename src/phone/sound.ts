import { AudioModule, type AudioPlayer, createAudioPlayer, type RecordingOptions, RecordingPresets, setAudioModeAsync } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { VoiceNote } from '../client/types';
import { type Bytes, type Sarvam, sayable } from '../core/sarvam';
import { fromBase64 } from '../logic/jobs';
import { needsTranslation, voiceFor } from '../logic/language';

/** Speech, small, and on Android in a form that can be cut: Saaras takes 30 seconds at a time. */
export const RECORDING: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  directory: 'document',
  isMeteringEnabled: true,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 48000,
  android: { extension: '.aac', outputFormat: 'aac_adts', audioEncoder: 'aac' },
};

export const recorded = async (note: VoiceNote): Promise<Bytes> =>
  Platform.OS === 'web' ? new Uint8Array(await (await fetch(note.uri)).arrayBuffer()) : new File(note.uri).bytes();

/** Asking pauses the app on Android, also for what was allowed long ago, so it is asked only when it must be. */
export async function mayListen(): Promise<boolean> {
  return (await AudioModule.getRecordingPermissionsAsync()).granted || (await AudioModule.requestRecordingPermissionsAsync()).granted;
}

/** Letting go of a player does not silence it on Android: it plays on until it is cleaned up. */
function silence(player: AudioPlayer) {
  player.pause();
  player.remove();
}

/** Rings until it is told to stop. */
export function ring(): () => void {
  const player = createAudioPlayer(require('../../assets/ring.wav'));
  player.loop = true;
  void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false }).catch(() => {});
  player.play();
  return () => silence(player);
}

/** One voice at a time. */
let playing: { player: AudioPlayer; end(): void } | null = null;
let turn = 0;

export function hush(): void {
  turn += 1;
  playing?.end();
}

/** What was put into another language lately: a greeting is said again and again, and so is a message listened to twice. */
const translated = new Map<string, string>();
const MOST_TRANSLATED = 30;

/** The words and their language, in the one the person chose. Without a connection to the translator, as they are. */
async function inLanguage(sarvam: Sarvam, text: string, wanted: string, known?: string): Promise<[text: string, language: string]> {
  const words = sayable(text);
  if (!needsTranslation(words, wanted, known)) return [words, wanted || voiceFor(words, known)];
  const key = `${wanted} ${words}`;
  const had = translated.get(key) ?? (await sarvam.translate(words, wanted).catch(() => null));
  if (!had) return [words, voiceFor(words, known)];
  translated.set(key, had);
  if (translated.size > MOST_TRANSLATED) translated.delete(translated.keys().next().value!);
  return [had, wanted];
}

/** `wanted` is the language chosen in Settings, or empty. `known` is the one the text was written in, when that is known. */
export type Tongue = { wanted: string; known?: string };

/** Says it with Bulbul, and ends when it is said or stopped. `false`: there was nothing to say, or no voice for it. */
export async function say(sarvam: Sarvam, text: string, { wanted, known }: Tongue): Promise<boolean> {
  hush();
  const mine = turn;
  const [words, language] = await inLanguage(sarvam, text, wanted, known);
  if (mine !== turn) return true;
  const audio = await sarvam.speak(words, language);
  if (!audio) return false;
  if (mine !== turn) return true;
  let uri = `data:audio/mpeg;base64,${audio}`;
  let file: File | null = null;
  if (Platform.OS !== 'web') {
    const folder = new Directory(Paths.cache, 'said');
    folder.create({ intermediates: true, idempotent: true });
    file = new File(folder, `${mine}.mp3`);
    file.create({ overwrite: true });
    await file.write(fromBase64(audio));
    uri = file.uri;
  }
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  if (mine !== turn) return true;
  await new Promise<void>((done) => {
    const player = createAudioPlayer(uri);
    const end = () => {
      if (playing?.player !== player) return;
      playing = null;
      silence(player);
      done();
    };
    playing = { player, end };
    player.addListener('playbackStatusUpdate', (now) => now.didJustFinish && end());
    player.play();
  });
  if (file?.exists) file.delete();
  return true;
}
