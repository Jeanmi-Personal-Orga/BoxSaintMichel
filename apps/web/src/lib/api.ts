import type { ApiErrorBody } from '@loumybox/shared';

/** Textes de la charte éditoriale (« Messages d'erreur »). */
export const NETWORK_MESSAGE = 'Pas de connexion Internet. Vérifiez votre réseau, puis réessayez.';
export const SERVER_MESSAGE =
  'Un problème est survenu de notre côté. Réessayez dans quelques instants.';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type Options = { method?: string; body?: unknown; signal?: AbortSignal };

/** Appelé quand la session est terminée (installé par le fournisseur de session). */
let onSessionEnded: (() => void) | null = null;
export const setSessionEndedHandler = (handler: (() => void) | null) => {
  onSessionEnded = handler;
};

/**
 * Requête vers l'API par le relais du site. Le corps peut être un objet (envoyé en JSON) ou un
 * fichier (`Blob`, envoyé tel quel avec son type). Renvoie le JSON, ou `null` pour une 204.
 */
export async function api<T>(path: string, { method = 'GET', body, signal }: Options = {}) {
  const headers: Record<string, string> = { 'x-loumybox': '1', accept: 'application/json' };
  let payload: BodyInit | undefined;
  if (body instanceof Blob) {
    payload = body;
    headers['content-type'] = body.type;
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    headers['content-type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(`/api/proxy${path}`, { method, headers, body: payload, signal });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
  }
  if (res.status === 204) return null as T;
  const data = (await res.json().catch(() => null)) as T | ApiErrorBody | null;
  if (res.ok) return data as T;

  const error = (data as ApiErrorBody | null)?.error;
  if (res.status === 401) onSessionEnded?.();
  if (!error || res.status >= 500) {
    throw new ApiError(res.status, error?.code ?? 'SERVER_ERROR', SERVER_MESSAGE);
  }
  throw new ApiError(res.status, error.code, error.message, error.details);
}

/** Lien de téléchargement d'un fichier servi par l'API (le relais ajoute la session). */
export const fileUrl = (path: string) => `/api/proxy${path}`;
