import { Text, View } from 'react-native';
import { CompanySwitcher } from '../../src/components/CompanySwitcher';
import { Card, EmptyState, Screen } from '../../src/components/Screen';
import { type BadgeStatus, StatusBadge } from '../../src/components/StatusBadge';
import { useSession } from '../../src/session/SessionProvider';

const STATUSES: BadgeStatus[] = ['libre', 'occupe', 'attente', 'impaye'];

export default function HomeScreen() {
  const { company } = useSession();

  if (!company) {
    return (
      <Screen title="Accueil">
        <EmptyState text="Vous ne faites partie d'aucune société pour l'instant. Demandez au propriétaire de vous inviter : l'invitation arrive par email." />
      </Screen>
    );
  }

  return (
    <Screen title="Accueil" header={<CompanySwitcher />}>
      <EmptyState text="Aucune demande en attente. Les nouvelles demandes apparaîtront ici." />
      <Card>
        <Text className="font-semibold text-subtitle text-foreground">Statuts des box</Text>
        <View className="flex-row flex-wrap gap-2">
          {STATUSES.map((status) => (
            <StatusBadge key={status} status={status} />
          ))}
        </View>
      </Card>
    </Screen>
  );
}
