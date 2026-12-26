import { router } from 'expo-router';

import type { ChatFile } from '../client/types';

let file: ChatFile | null = null;

/** Opens a file on its own screen. It is handed over here and not in the address, which any app could make up. */
export function view(it: ChatFile) {
  file = it;
  router.push('/file');
}
export const viewed = () => file;
