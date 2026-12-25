import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const web = Platform.OS === 'web';
const onPage = new Map<string, string>();

/** One value in the phone's secure store. A browser has none, so what is secret stays there only until the page closes. */
function kept(name: string, secret = false) {
  return {
    async load(): Promise<string | null> {
      if (!web) return SecureStore.getItemAsync(name);
      return secret ? (onPage.get(name) ?? null) : localStorage.getItem(name);
    },
    async save(text: string): Promise<void> {
      if (!web) await SecureStore.setItemAsync(name, text);
      else if (secret) onPage.set(name, text);
      else localStorage.setItem(name, text);
    },
    async forget(): Promise<void> {
      if (!web) await SecureStore.deleteItemAsync(name);
      onPage.delete(name);
      if (web) localStorage.removeItem(name);
    },
  };
}

export const store = {
  settings: kept('settings'),
  /** Which models: the one it thinks with, and the one on a computer. */
  models: kept('models'),
  person: kept('person', true),
  sarvam: kept('sarvam-key', true),
  /** Whose that key is, and whether their account has it. */
  sarvamNote: kept('sarvam-note', true),
  /** This phone's id and signing key: whoever has them can give the person's computers work. */
  device: kept('device', true),
};

/** Earlier versions kept a Composio key here. Apps go through the account now, so it is taken off the phone. */
export const forgetOldKeys = () => kept('composio-key', true).forget();
