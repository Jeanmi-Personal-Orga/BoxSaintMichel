import { ROLE_LABELS } from '@loumybox/shared';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../src/components/Button';
import { Card, Screen } from '../../src/components/Screen';
import { useSession } from '../../src/session/SessionProvider';

export default function AccountScreen() {
  const { me, signOut } = useSession();
  const [leaving, setLeaving] = useState(false);
  if (!me) return null;

  return (
    <Screen title="Compte">
      <Card>
        <Text className="font-semibold text-subtitle text-foreground">
          {me.firstName} {me.lastName}
        </Text>
        <Text className="font-sans text-body text-muted">{me.email}</Text>
      </Card>

      {me.companies.length > 0 ? (
        <Card>
          <Text className="font-semibold text-subtitle text-foreground">Mes sociétés</Text>
          {me.companies.map((company) => (
            <View key={company.id} className="flex-row items-center justify-between gap-4">
              <Text className="flex-1 font-sans text-body text-foreground">{company.name}</Text>
              <Text className="font-medium text-label text-muted">{ROLE_LABELS[company.role]}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Button
        label="Se déconnecter"
        variant="secondary"
        loading={leaving}
        onPress={async () => {
          setLeaving(true);
          await signOut();
        }}
      />
    </Screen>
  );
}
