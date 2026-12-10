import { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../session/SessionProvider';
import { Button } from './Button';

/** Session gardée mais API injoignable : on ne déconnecte pas, on propose de réessayer. */
export function Unreachable() {
  const { reload, signOut } = useSession();
  const [retrying, setRetrying] = useState(false);

  return (
    <SafeAreaView className="flex-1 bg-background px-5">
      <View className="flex-1 justify-center gap-4">
        <Text accessibilityRole="header" className="font-serif text-screen-title text-foreground">
          Connexion impossible
        </Text>
        <Text className="font-sans text-body text-muted">
          Pas de connexion Internet, ou le serveur ne répond pas. Vérifiez votre réseau, puis
          réessayez.
        </Text>
      </View>
      <View className="gap-3 pb-4">
        <Button
          label="Réessayer la connexion"
          loading={retrying}
          onPress={async () => {
            setRetrying(true);
            await reload();
            setRetrying(false);
          }}
        />
        <Button label="Se déconnecter" variant="secondary" onPress={() => void signOut()} />
      </View>
    </SafeAreaView>
  );
}
