import { EmptyState, Screen } from '../../src/components/Screen';

export default function AccountScreen() {
  return (
    <Screen title="Compte">
      <EmptyState text="La connexion arrive bientôt : vous retrouverez ici votre profil et vos sociétés." />
    </Screen>
  );
}
