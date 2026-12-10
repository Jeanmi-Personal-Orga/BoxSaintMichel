import { useEffect, useRef } from 'react';
import { ApiError } from '@/lib/api';

/**
 * Erreur de l'API sur un formulaire : chaque détail de validation est proposé à `place`
 * (chemin du champ côté API, message), qui le met sous son champ et renvoie true. Renvoie le
 * message général à afficher, ou null si tout a trouvé sa place sous un champ.
 */
export function applyApiError(
  error: unknown,
  place: (path: string, message: string) => boolean,
): string | null {
  if (!(error instanceof ApiError)) return 'Un problème est survenu. Réessayez.';
  if (error.code === 'VALIDATION_ERROR' && Array.isArray(error.details)) {
    const details = error.details as { path: string; message: string }[];
    const placed = details.map((d) => place(d.path, d.message));
    if (placed.length > 0 && placed.every(Boolean)) return null;
  }
  return error.message;
}

/**
 * Remet un formulaire à zéro à chaque ouverture de son panneau, ou quand il passe à un autre
 * objet ; jamais pendant la saisie (un rechargement des données ne l'efface pas).
 */
export function useResetOnOpen(open: boolean, key: string, onOpen: () => void) {
  const last = useRef<string | null>(null);
  const callback = useRef(onOpen);
  callback.current = onOpen;
  useEffect(() => {
    const target = open ? key : null;
    if (target === last.current) return;
    last.current = target;
    if (target !== null) callback.current();
  }, [open, key]);
}
