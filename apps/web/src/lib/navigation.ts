/** Adresse de retour après connexion : seulement une page de l'espace, jamais un autre site. */
export function safeNext(value: string | null) {
  if (!value || !value.startsWith('/gestion') || value.startsWith('//')) return '/gestion';
  return value;
}
