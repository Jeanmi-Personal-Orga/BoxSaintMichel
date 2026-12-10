import type { StoredTokens, TokenStore } from './api';

// Version navigateur, pour le développement (`expo start --web`) : expo-secure-store n'existe
// pas sur le web. L'app installée sur un téléphone utilise toujours le trousseau (storage.ts).
const TOKENS_KEY = 'loumybox.tokens';
const COMPANY_KEY = 'loumybox.companyId';

export const tokenStore: TokenStore = {
  async load() {
    const raw = localStorage.getItem(TOKENS_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredTokens;
    } catch {
      return null;
    }
  },
  save: async (tokens) => localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens)),
  clear: async () => localStorage.removeItem(TOKENS_KEY),
};

export const companyStore = {
  load: async () => localStorage.getItem(COMPANY_KEY),
  save: async (id: string) => localStorage.setItem(COMPANY_KEY, id),
  clear: async () => localStorage.removeItem(COMPANY_KEY),
};
