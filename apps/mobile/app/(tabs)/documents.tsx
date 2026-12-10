import { EmptyState, Screen } from '../../src/components/Screen';

export default function DocumentsScreen() {
  return (
    <Screen title="Documents">
      <EmptyState text="Les baux, états des lieux et quittances de vos box apparaîtront ici." />
    </Screen>
  );
}
