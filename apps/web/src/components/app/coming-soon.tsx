import { EmptyState } from './states';

/** Page prévue dans une prochaine tâche de la version web. */
export function ComingSoon({ what }: { what: string }) {
  return (
    <EmptyState
      title="Cette page arrive bientôt"
      description={`${what} En attendant, les autres pages du menu restent disponibles.`}
    />
  );
}
