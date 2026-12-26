import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { FileToSend, KeptFile } from '../client/types';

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

/** Opens a finished file in whichever app shows such files. `false`: no app here does. */
export async function openFile(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<boolean> {
  if (web) return saveOnWeb(name, bytes);
  const into = new Directory(Paths.cache, 'finished');
  into.create({ intermediates: true, idempotent: true });
  const file = new File(into, plainName(name));
  file.create({ overwrite: true });
  await file.write(bytes);
  if (!(await file.canPreview())) return false;
  await file.preview();
  return true;
}

/** Saves a finished file where the person says. `false`: they changed their mind. */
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
        Array.from(input.files ?? [], (f) => ({ name: f.name, size: f.size, bytes: async () => new Uint8Array(await f.arrayBuffer()) })),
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
