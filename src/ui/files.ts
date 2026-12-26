import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { ChatFile, FileToSend, KeptFile } from '../client/types';

/** Copies of what was attached go after this long. Until then they open from the conversation. */
const KEEP_MS = 14 * 86_400_000;
const web = Platform.OS === 'web';
let picks = 0;

/** A name with nothing in it that could lead out of a folder. */
const plainName = (name: string) => name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '') || 'file';

/** A file picked earlier. */
export const keptFile = (kept: KeptFile): FileToSend => ({ ...kept, bytes: () => new File(kept.path).bytes() });

/** Android's own file and photo picker. Empty when the person closed it. */
export async function pickFiles(): Promise<FileToSend[]> {
  if (web) return pickOnWeb();
  const picked = await File.pickFileAsync({ multipleFiles: true });
  if (picked.canceled) return [];
  // Android names a picked file by a number. A copy of it gets its real name, and stays readable until it is sent.
  const all = new Directory(Paths.document, 'attached');
  for (const old of all.exists ? all.list() : []) if (Date.now() - parseInt(old.name, 10) > KEEP_MS) old.delete();
  const into = new Directory(all, `${Date.now()}-${++picks}`);
  into.create({ intermediates: true, idempotent: true });
  const files: FileToSend[] = [];
  for (const [i, file] of picked.result.entries()) {
    const own = into.createDirectory(String(i));
    await file.copy(own);
    const copy = own.list().find((f): f is File => f instanceof File);
    if (!copy) continue;
    // `name` is already decoded.
    files.push(keptFile({ name: copy.name, size: copy.size, path: copy.uri }));
  }
  return files;
}

/** A file that is on this phone. */
export type Here = { uri: string; bytes(): Promise<Uint8Array<ArrayBuffer>> };

/** Gets a file of the chat: the copy that was sent, or what a job made, fetched once. `null`: the copy is gone by now. */
export async function fileHere(file: ChatFile, fetchFile: ((job: string, file: ChatFile) => Promise<Uint8Array<ArrayBuffer>>) | undefined): Promise<Here | null> {
  if (!file.job) {
    if (!file.path) return null;
    if (web) return { uri: file.path, bytes: async () => new Uint8Array(await (await fetch(file.path!)).arrayBuffer()) };
    const kept = new File(file.path);
    return kept.exists ? { uri: kept.uri, bytes: () => kept.bytes() } : null;
  }
  const get = () => {
    if (!fetchFile) throw new Error('Sign in to fetch this file.');
    return fetchFile(file.job!, file);
  };
  if (web) {
    const bytes = await get();
    return { uri: URL.createObjectURL(new Blob([bytes])), bytes: async () => bytes };
  }
  const into = new Directory(Paths.cache, 'finished', plainName(`${file.job}-${file.index}`));
  const kept = new File(into, plainName(file.name));
  if (!kept.exists || kept.size !== file.size) {
    const bytes = await get();
    into.create({ intermediates: true, idempotent: true });
    kept.create({ overwrite: true });
    await kept.write(bytes);
  }
  return { uri: kept.uri, bytes: () => kept.bytes() };
}

/** Where a page of a document is drawn into. Android clears it when it needs the room. */
export function drawnInto(name: string): string {
  const into = new Directory(Paths.cache, 'finished', 'pages');
  into.create({ intermediates: true, idempotent: true });
  return new File(into, plainName(name)).uri;
}

/** Hands a file to whichever app shows such files. `false`: no app here does. */
export async function openElsewhere(name: string, here: Here): Promise<boolean> {
  if (web) return saveOnWeb(name, await here.bytes());
  const file = new File(here.uri);
  if (!(await file.canPreview())) return false;
  await file.preview();
  return true;
}

/** Saves a file where the person says. `false`: they changed their mind. */
export async function saveFile(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<boolean> {
  if (web) return saveOnWeb(name, bytes);
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return false;
  }
  // Under this type Android keeps the name as it is.
  await folder.createFile(plainName(name), 'application/octet-stream').write(bytes);
  return true;
}

function pickOnWeb(): Promise<FileToSend[]> {
  return new Promise((done) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = () =>
      done(
        Array.from(input.files ?? [], (f) => ({ name: f.name, size: f.size, path: URL.createObjectURL(f), bytes: async () => new Uint8Array(await f.arrayBuffer()) })),
      );
    input.oncancel = () => done([]);
    input.click();
  });
}

function saveOnWeb(name: string, bytes: Uint8Array<ArrayBuffer>): boolean {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes]));
  link.download = plainName(name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return true;
}
