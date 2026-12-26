import { router } from 'expo-router';

import type { ChatFile } from '../client/types';
import type { Spot } from '../core/acts';

let file: ChatFile | null = null;

/** Opens a file on its own screen. It is handed over here and not in the address, which any app could make up. */
export function view(it: ChatFile) {
  file = it;
  router.push('/file');
}
export const viewed = () => file;

let map: Spot | null = null;

/** Opens a card's places on a map of their own. */
export function viewMap(at: Spot) {
  map = at;
  router.push('/map');
}
export const viewedMap = () => map;
