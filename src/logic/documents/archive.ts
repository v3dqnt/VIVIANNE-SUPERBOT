import { strFromU8, unzipSync } from 'fflate';

import { toBase64 } from '../jobs';
import { type Node, nodes, read } from './xml';

/** Together, unpacked. A small file can unpack to more than the phone has. */
const MOST = 48 * 1024 * 1024;
const MOST_PICTURE = 6 * 1024 * 1024;
const PICTURES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };

export type Archive = {
  names: string[];
  text(name: string): string;
  xml(name: string): Node | undefined;
  /** A picture inside, ready to be shown. */
  picture(name: string | undefined): string | undefined;
  /** What the relations of a part of an Office file point to. */
  links(part: string): Record<string, string>;
};

/** A name as another part of the archive writes it: from its own folder, or from the top. */
export function resolve(from: string, target: string): string {
  const parts = target.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const step of target.split('/')) {
    if (step === '..') parts.pop();
    else if (step && step !== '.') parts.push(step);
  }
  return parts.join('/');
}

export function archive(bytes: Uint8Array): Archive {
  let room = MOST;
  const names: string[] = [];
  // `originalSize` is only what the archive says of itself, but fflate gives out no more than that.
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      names.push(name);
      if (name.endsWith('/') || originalSize > room) return false;
      room -= originalSize;
      return true;
    },
  });
  const text = (name: string) => (files[name] ? strFromU8(files[name]) : '');
  const xml = (name: string) => (files[name] ? read(text(name)) : undefined);
  return {
    names: names.filter((n) => !n.endsWith('/')),
    text,
    xml,
    picture(name) {
      const type = PICTURES[name?.toLowerCase().split('.').pop() ?? ''];
      const found = name && files[name];
      return type && found && found.length <= MOST_PICTURE ? `data:${type};base64,${toBase64(found as Uint8Array<ArrayBuffer>)}` : undefined;
    },
    links(part) {
      const at = part.lastIndexOf('/');
      const found = xml(`${part.slice(0, at + 1)}_rels/${part.slice(at + 1)}.rels`);
      return Object.fromEntries(
        nodes(nodes(found)[0]).map(({ at: a }) => [a.Id ?? '', a.TargetMode === 'External' ? (a.Target ?? '') : resolve(part, a.Target ?? '')]),
      );
    },
  };
}
