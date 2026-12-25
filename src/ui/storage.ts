import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SETTINGS = 'settings';
const TOKEN = 'hub-token';
const web = Platform.OS === 'web';

export async function loadSettings(): Promise<string | null> {
  return web ? localStorage.getItem(SETTINGS) : SecureStore.getItemAsync(SETTINGS);
}

export async function saveSettings(text: string): Promise<void> {
  if (web) localStorage.setItem(SETTINGS, text);
  else await SecureStore.setItemAsync(SETTINGS, text);
}

// A token is only ever kept in the phone's secure store, never in a browser.
export async function loadToken(): Promise<string | null> {
  return web ? null : SecureStore.getItemAsync(TOKEN);
}

export async function saveToken(token: string): Promise<void> {
  if (!web) await SecureStore.setItemAsync(TOKEN, token);
}

export async function forgetToken(): Promise<void> {
  if (!web) await SecureStore.deleteItemAsync(TOKEN);
}

const CHOICE = 'model';
const CODE = 'pairing-code';

/** The model the person picked. */
export async function loadChoice(): Promise<string | null> {
  return web ? localStorage.getItem(CHOICE) : SecureStore.getItemAsync(CHOICE);
}

export async function saveChoice(text: string): Promise<void> {
  if (web) localStorage.setItem(CHOICE, text);
  else await SecureStore.setItemAsync(CHOICE, text);
}

// Whoever has this code can give the computer work, so in a browser it is only kept until the page closes.
let codeOnWeb: string | null = null;

export const pairing = {
  load: async () => (web ? codeOnWeb : SecureStore.getItemAsync(CODE)),
  async save(code: string) {
    if (web) codeOnWeb = code;
    else await SecureStore.setItemAsync(CODE, code);
  },
  async forget() {
    if (web) codeOnWeb = null;
    else await SecureStore.deleteItemAsync(CODE);
  },
};
