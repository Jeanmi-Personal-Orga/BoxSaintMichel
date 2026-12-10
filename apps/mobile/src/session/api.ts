import type { ApiErrorBody, AuthTokens } from '@loumybox/shared';

/** Jetons gardés sur le téléphone, avec l'heure d'expiration du jeton d'accès. */
export type StoredTokens = AuthTokens & { accessExpiresAt: number };

/** Stockage des jetons : trousseau du téléphone (iOS, Android) ou navigateur (web). */
export type TokenStore = {
  load(): Promise<StoredTokens | null>;
  save(tokens: StoredTokens): Promise<void>;
  clear(): Promise<void>;
};

export const NETWORK_ERROR = 'NETWORK_ERROR';

/** Textes de la charte éditoriale (« Messages d'erreur »). */
const NETWORK_MESSAGE = 'Pas de connexion Internet. Vérifiez votre réseau, puis réessayez.';
const SERVER_MESSAGE = 'Un problème est survenu de notre côté. Réessayez dans quelques instants.';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Marge avant l'expiration : on renouvelle un peu avant que le serveur refuse le jeton. */
const EXPIRY_MARGIN_MS = 30_000;

type Options = {
  baseUrl: string;
  store: TokenStore;
  fetch?: typeof fetch;
  now?: () => number;
  /** Appelé quand la session n'est plus valable (renouvellement refusé par le serveur). */
  onSessionEnded?: () => void;
};

type RequestOptions = { method?: string; body?: unknown; auth?: boolean };

export function createApi({
  baseUrl,
  store,
  fetch = globalThis.fetch,
  now = Date.now,
  onSessionEnded,
}: Options) {
  let tokens: StoredTokens | null = null;
  let loaded = false;
  // Un seul renouvellement à la fois : plusieurs requêtes qui expirent ensemble attendent le même.
  let refreshing: Promise<StoredTokens> | null = null;

  async function current() {
    if (!loaded) {
      tokens = await store.load();
      loaded = true;
    }
    return tokens;
  }

  async function setTokens(next: AuthTokens | null) {
    loaded = true;
    if (!next) {
      tokens = null;
      await store.clear();
      return null;
    }
    tokens = { ...next, accessExpiresAt: now() + next.expiresIn * 1000 };
    await store.save(tokens);
    return tokens;
  }

  async function send(
    path: string,
    { method = 'GET', body }: RequestOptions,
    accessToken?: string,
  ) {
    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, NETWORK_ERROR, NETWORK_MESSAGE);
    }
    if (response.status === 204) return undefined;
    const data: unknown = await response.json().catch(() => undefined);
    if (response.ok) return data;
    const error = (data as Partial<ApiErrorBody> | undefined)?.error;
    if (response.status >= 500 || !error) {
      throw new ApiError(response.status, error?.code ?? 'INTERNAL_ERROR', SERVER_MESSAGE);
    }
    throw new ApiError(response.status, error.code, error.message);
  }

  function endSession() {
    void setTokens(null);
    onSessionEnded?.();
  }

  function refresh(refreshToken: string) {
    refreshing ??= (async () => {
      try {
        const next = (await send('/auth/refresh', {
          method: 'POST',
          body: { refreshToken },
        })) as AuthTokens;
        return (await setTokens(next))!;
      } catch (error) {
        // Seul un refus du serveur ferme la session. Hors ligne, on garde les jetons pour plus tard.
        if (error instanceof ApiError && error.status === 401) endSession();
        throw error;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function validAccessToken() {
    const stored = await current();
    if (!stored) throw new ApiError(401, 'UNAUTHORIZED', 'Connectez-vous pour continuer.');
    if (stored.accessExpiresAt - EXPIRY_MARGIN_MS > now()) return stored.accessToken;
    return (await refresh(stored.refreshToken)).accessToken;
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    if (options.auth === false) return (await send(path, options)) as T;
    const accessToken = await validAccessToken();
    try {
      return (await send(path, options, accessToken)) as T;
    } catch (error) {
      // Jeton refusé alors qu'il semblait valable (horloge du téléphone décalée) : un essai de plus.
      if (!(error instanceof ApiError) || error.code !== 'TOKEN_EXPIRED') throw error;
      const stored = await current();
      if (!stored) throw error;
      const renewed = await refresh(stored.refreshToken);
      return (await send(path, options, renewed.accessToken)) as T;
    }
  }

  return {
    request,
    /** Une session est-elle gardée sur l'appareil ? */
    async hasSession() {
      return (await current()) !== null;
    },
    async login(email: string, password: string) {
      const next = (await send('/auth/login', {
        method: 'POST',
        body: { email, password },
      })) as AuthTokens;
      await setTokens(next);
    },
    /** Ferme la session sur l'appareil, même si le serveur ne répond pas. */
    async logout() {
      const stored = await current();
      if (stored) {
        try {
          await request('/auth/logout', {
            method: 'POST',
            body: { refreshToken: stored.refreshToken },
          });
        } catch {
          // Le jeton de renouvellement expirera seul au bout de 30 jours.
        }
      }
      await setTokens(null);
    },
  };
}

export type Api = ReturnType<typeof createApi>;
