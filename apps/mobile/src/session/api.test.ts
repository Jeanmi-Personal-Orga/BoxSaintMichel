import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApi, NETWORK_ERROR, type StoredTokens, type TokenStore } from './api';

/** Trousseau en mémoire : `saved` joue le rôle du stockage qui survit à la fermeture de l'app. */
function memoryStore(initial: StoredTokens | null = null) {
  const box = { saved: initial };
  const store: TokenStore = {
    load: async () => box.saved,
    save: async (tokens) => {
      box.saved = tokens;
    },
    clear: async () => {
      box.saved = null;
    },
  };
  return { store, box };
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const tokens = (n: number) => ({ accessToken: `a${n}`, expiresIn: 900, refreshToken: `r${n}` });

type Call = { path: string; method: string; auth: string | null; body: unknown };

/** Faux serveur : chaque route répond par une fonction ; les appels sont notés. */
function fakeServer(routes: Record<string, (call: Call) => Response | Promise<Response>>) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace('http://api', '');
    const headers = new Headers(init?.headers);
    const call = {
      path,
      method: init?.method ?? 'GET',
      auth: headers.get('Authorization'),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const route = routes[`${call.method} ${path}`];
    if (!route) throw new Error(`route inattendue ${call.method} ${path}`);
    return route(call);
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
}

const NOW = 1_000_000;

describe('createApi', () => {
  it('garde les jetons de connexion et les retrouve au relancement', async () => {
    const { store, box } = memoryStore();
    const server = fakeServer({
      'POST /auth/login': () => json(200, tokens(1)),
      'GET /me': (call) => json(200, { auth: call.auth }),
    });
    const api = createApi({ baseUrl: 'http://api', store, fetch: server.fetch, now: () => NOW });
    await api.login('a@b.fr', 'secret123');
    expect(box.saved).toEqual({ ...tokens(1), accessExpiresAt: NOW + 900_000 });

    // Nouvelle instance = app fermée puis rouverte : la session est relue dans le trousseau.
    const reopened = createApi({
      baseUrl: 'http://api',
      store,
      fetch: server.fetch,
      now: () => NOW,
    });
    expect(await reopened.hasSession()).toBe(true);
    expect(await reopened.request('/me')).toEqual({ auth: 'Bearer a1' });
  });

  it('renouvelle le jeton expiré avant la requête, une seule fois pour plusieurs requêtes', async () => {
    const { store, box } = memoryStore({ ...tokens(1), accessExpiresAt: NOW - 1 });
    const server = fakeServer({
      'POST /auth/refresh': () => json(200, tokens(2)),
      'GET /me': (call) => json(200, { auth: call.auth }),
    });
    const api = createApi({ baseUrl: 'http://api', store, fetch: server.fetch, now: () => NOW });
    const results = await Promise.all([api.request('/me'), api.request('/me')]);
    expect(results).toEqual([{ auth: 'Bearer a2' }, { auth: 'Bearer a2' }]);
    expect(server.calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1);
    expect(server.calls[0]?.body).toEqual({ refreshToken: 'r1' });
    expect(box.saved?.refreshToken).toBe('r2');
  });

  it('renouvelle et réessaie quand le serveur répond TOKEN_EXPIRED', async () => {
    const { store } = memoryStore({ ...tokens(1), accessExpiresAt: NOW + 600_000 });
    const server = fakeServer({
      'POST /auth/refresh': () => json(200, tokens(2)),
      'GET /me': (call) =>
        call.auth === 'Bearer a1'
          ? json(401, { error: { code: 'TOKEN_EXPIRED', message: 'Session expirée' } })
          : json(200, { ok: true }),
    });
    const api = createApi({ baseUrl: 'http://api', store, fetch: server.fetch, now: () => NOW });
    expect(await api.request('/me')).toEqual({ ok: true });
  });

  it('ferme la session quand le serveur refuse le renouvellement', async () => {
    const { store, box } = memoryStore({ ...tokens(1), accessExpiresAt: NOW - 1 });
    const onSessionEnded = vi.fn();
    const server = fakeServer({
      'POST /auth/refresh': () =>
        json(401, { error: { code: 'INVALID_REFRESH_TOKEN', message: 'Session expirée' } }),
    });
    const api = createApi({
      baseUrl: 'http://api',
      store,
      fetch: server.fetch,
      now: () => NOW,
      onSessionEnded,
    });
    await expect(api.request('/me')).rejects.toMatchObject({ code: 'INVALID_REFRESH_TOKEN' });
    expect(onSessionEnded).toHaveBeenCalledOnce();
    expect(box.saved).toBeNull();
  });

  it('garde la session hors ligne', async () => {
    const saved = { ...tokens(1), accessExpiresAt: NOW - 1 };
    const { store, box } = memoryStore(saved);
    const onSessionEnded = vi.fn();
    const fetch = vi.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof globalThis.fetch;
    const api = createApi({ baseUrl: 'http://api', store, fetch, now: () => NOW, onSessionEnded });
    const error = await api.request('/me').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: NETWORK_ERROR });
    expect((error as Error).message).toMatch(/Pas de connexion Internet/);
    expect(onSessionEnded).not.toHaveBeenCalled();
    expect(box.saved).toEqual(saved);
  });

  it('remonte le message de l’API, et un message de la charte pour une erreur serveur', async () => {
    const { store } = memoryStore();
    const server = fakeServer({
      'POST /auth/login': () =>
        json(401, {
          error: { code: 'INVALID_CREDENTIALS', message: 'Email ou mot de passe incorrect.' },
        }),
      'GET /health': () => new Response('<html>Bad gateway</html>', { status: 502 }),
    });
    const api = createApi({ baseUrl: 'http://api', store, fetch: server.fetch });
    await expect(api.login('a@b.fr', 'x')).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Email ou mot de passe incorrect.',
    });
    await expect(api.request('/health', { auth: false })).rejects.toMatchObject({
      status: 502,
      message: 'Un problème est survenu de notre côté. Réessayez dans quelques instants.',
    });
  });

  it('se déconnecte sur l’appareil même si le serveur ne répond pas', async () => {
    const { store, box } = memoryStore({ ...tokens(1), accessExpiresAt: NOW + 600_000 });
    const server = fakeServer({ 'POST /auth/logout': () => json(503) });
    const api = createApi({ baseUrl: 'http://api', store, fetch: server.fetch, now: () => NOW });
    await api.logout();
    expect(server.calls[0]).toMatchObject({ auth: 'Bearer a1', body: { refreshToken: 'r1' } });
    expect(box.saved).toBeNull();
    expect(await api.hasSession()).toBe(false);
  });
});
