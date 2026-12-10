import { EmptyState, Screen } from '../../src/components/Screen';

export default function PaymentsScreen() {
  return (
    <Screen title="Paiements">
      <EmptyState text="Tous les loyers du mois sont à jour." />
    </Screen>
  );
}
