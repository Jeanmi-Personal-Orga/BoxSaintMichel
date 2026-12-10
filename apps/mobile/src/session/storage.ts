import * as SecureStore from 'expo-secure-store';
import type { StoredTokens, TokenStore } from './api';

// iOS : trousseau ; Android : Keystore. Lisible seulement quand l'appareil a été déverrouillé.
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const TOKENS_KEY = 'loumybox.tokens';
const COMPANY_KEY = 'loumybox.companyId';

export const tokenStore: TokenStore = {
  async load() {
    const raw = await SecureStore.getItemAsync(TOKENS_KEY, options);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredTokens;
    } catch {
      return null;
    }
  },
  save: (tokens) => SecureStore.setItemAsync(TOKENS_KEY, JSON.stringify(tokens), options),
  clear: () => SecureStore.deleteItemAsync(TOKENS_KEY, options),
};

export const companyStore = {
  load: () => SecureStore.getItemAsync(COMPANY_KEY, options),
  save: (id: string) => SecureStore.setItemAsync(COMPANY_KEY, id, options),
  clear: () => SecureStore.deleteItemAsync(COMPANY_KEY, options),
};
