import { StaticMapImageManager } from '@maplibre/maplibre-react-native';
import { TurboModuleRegistry } from 'react-native';

const WAIT_MS = 15_000;
const MOST = 24;
const kept = new Map<string, Promise<string>>();

/** A picture of a map, drawn once. A live map for each card would hold up the whole conversation. */
export function snapshot(view: { mapStyle: string; center: [number, number]; zoom: number; width: number; height: number }): Promise<string> {
  const key = JSON.stringify(view);
  const had = kept.get(key);
  if (had) return had;
  // The library starts MapLibre only when this module is first loaded, which a map view does and a still picture does
  // not: without it, the first picture made before any map would crash the app. Its start is queued ahead of the picture.
  TurboModuleRegistry.get('MLRNMapViewModule');
  // Without a connection it never answers.
  const late = new Promise<never>((_, fail) => setTimeout(() => fail(new Error('late')), WAIT_MS));
  const made = Promise.race([StaticMapImageManager.createImage({ ...view, output: 'file', logo: false }), late]);
  made.catch(() => kept.delete(key));
  if (kept.size >= MOST) kept.delete(kept.keys().next().value!);
  kept.set(key, made);
  return made;
}
