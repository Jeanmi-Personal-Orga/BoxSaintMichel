import { Text, View } from 'react-native';
import { Card, EmptyState, Screen } from '../../src/components/Screen';
import { type BadgeStatus, StatusBadge } from '../../src/components/StatusBadge';

const STATUSES: BadgeStatus[] = ['libre', 'occupe', 'attente', 'impaye'];

export default function HomeScreen() {
  return (
    <Screen title="Accueil">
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
