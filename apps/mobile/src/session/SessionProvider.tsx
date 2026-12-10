import type { Me, MeCompany } from '@loumybox/shared';
import Constants from 'expo-constants';
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { type Api, ApiError, createApi } from './api';
import { pickCompany } from './companies';
import { companyStore, tokenStore } from './storage';

/**
 * Adresse de l'API. En développement, sans `EXPO_PUBLIC_API_URL`, on prend l'adresse de
 * l'ordinateur qui sert l'app (celle que le téléphone a scannée), port 4000.
 */
function apiUrl() {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:4000`;
}

type Status =
  /** Lecture de la session gardée sur l'appareil. */
  | 'loading'
  | 'signedOut'
  | 'signedIn'
  /** Session gardée, mais l'API ne répond pas : on propose de réessayer sans déconnecter. */
  | 'unreachable';

type Session = {
  status: Status;
  api: Api;
  me: Me | null;
  company: MeCompany | null;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  selectCompany(id: string): void;
  reload(): Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [company, setCompany] = useState<MeCompany | null>(null);

  const api = useMemo(
    () =>
      createApi({
        baseUrl: apiUrl(),
        store: tokenStore,
        // Renouvellement refusé (session fermée ailleurs, expirée) : retour à la connexion.
        onSessionEnded: () => {
          setMe(null);
          setCompany(null);
          setStatus('signedOut');
        },
      }),
    [],
  );

  const loadProfile = useCallback(async () => {
    try {
      const profile = await api.request<Me>('/me');
      setMe(profile);
      setCompany(pickCompany(profile.companies, await companyStore.load()));
      setStatus('signedIn');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await api.logout();
        setStatus('signedOut');
      } else {
        // Hors ligne, serveur arrêté, limite de requêtes : la session reste gardée.
        setStatus('unreachable');
      }
    }
  }, [api]);

  // Au lancement : la session gardée sur l'appareil survit à la fermeture de l'app.
  useEffect(() => {
    void (async () => {
      if (await api.hasSession()) await loadProfile();
      else setStatus('signedOut');
    })();
  }, [api, loadProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await api.login(email, password);
      await loadProfile();
    },
    [api, loadProfile],
  );

  const signOut = useCallback(async () => {
    await api.logout();
    await companyStore.clear();
    setMe(null);
    setCompany(null);
    setStatus('signedOut');
  }, [api]);

  const selectCompany = useCallback(
    (id: string) => {
      const next = me?.companies.find((c) => c.id === id);
      if (!next) return;
      setCompany(next);
      void companyStore.save(id);
    },
    [me],
  );

  const value = useMemo(
    () => ({ status, api, me, company, signIn, signOut, selectCompany, reload: loadProfile }),
    [status, api, me, company, signIn, signOut, selectCompany, loadProfile],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const session = use(SessionContext);
  if (!session) throw new Error('useSession hors de SessionProvider');
  return session;
}
