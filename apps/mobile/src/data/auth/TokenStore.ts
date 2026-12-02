import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { KeyValueStorage } from '../storage';

/** Where the session is kept: expo-secure-store on the phone (D-06). */
export interface TokenStore {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'pull-tab.session';

export const secureTokenStore: TokenStore = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (value) => SecureStore.setItemAsync(KEY, value),
  clear: () => SecureStore.deleteItemAsync(KEY),
};

/** Memory only: tokens are never written to browser storage. A reload signs you out. */
export function memoryTokenStore(): TokenStore {
  let value: string | null = null;
  return {
    get: async () => value,
    set: async (v) => {
      value = v;
    },
    clear: async () => {
      value = null;
    },
  };
}

/**
 * The stub sign-in's session in plain storage, so the web demo stays signed in after a reload (D-43).
 * Only for `StubAuthService`: its session is an invented demo user with no real token.
 */
export function demoTokenStore(storage: KeyValueStorage): TokenStore {
  const key = 'pull-tab.demo-session';
  return {
    get: () => storage.get(key),
    set: (value) => storage.set(key, value),
    clear: () => storage.remove(key),
  };
}

export function platformTokenStore(): TokenStore {
  return Platform.OS === 'web' ? memoryTokenStore() : secureTokenStore;
}
