import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { Disk } from '../core/disk';

const onWeb: Disk = {
  read: async (name) => localStorage.getItem(`disk/${name}`),
  write: async (name, text) => localStorage.setItem(`disk/${name}`, text),
  remove: async (name) => localStorage.removeItem(`disk/${name}`),
};

/** Files only this app can read. A new one is written beside the old one, and takes its place when it is whole. */
function onPhone(): Disk {
  const folder = new Directory(Paths.document, 'assistant');
  folder.create({ intermediates: true, idempotent: true });
  const fresh = (name: string) => new File(folder, `${name}.new`);
  return {
    async read(name) {
      const file = new File(folder, name);
      if (file.exists) return file.text();
      // The app closed between taking the old one away and putting the new one there.
      return fresh(name).exists ? fresh(name).text() : null;
    },
    async write(name, text) {
      const next = fresh(name);
      next.create({ overwrite: true });
      await next.write(text);
      await next.move(new File(folder, name), { overwrite: true });
    },
    async remove(name) {
      for (const file of [new File(folder, name), fresh(name)]) if (file.exists) file.delete();
    },
  };
}

export const disk: Disk = Platform.OS === 'web' ? onWeb : onPhone();

/** What was attached and recorded, when somebody signs out. */
export function forgetFiles(): void {
  if (Platform.OS === 'web') return;
  for (const folder of [new Directory(Paths.document, 'attached'), new Directory(Paths.document, 'Audio'), new Directory(Paths.cache, 'finished'), new Directory(Paths.cache, 'said')]) {
    if (folder.exists) folder.delete();
  }
}
