import { colors } from '@loumybox/shared/theme';
import { Tabs } from 'expo-router';
import {
  FileText,
  House,
  type LucideIcon,
  UserRound,
  Wallet,
  Warehouse,
} from 'lucide-react-native';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Icônes au trait fin (1,5 px), jamais pleines.
const icon =
  (Icon: LucideIcon) =>
  ({ focused }: { focused: boolean }) => (
    <Icon color={focused ? colors.primary : colors.muted} size={24} strokeWidth={1.5} />
  );

/**
 * Libellé dessiné ici plutôt que par React Navigation : le sien est tronqué (« Docume… ») à
 * 360 px, car chaque onglet garde 5 px de marge fixe de chaque côté. Sans troncature ni
 * rétrécissement, « Documents » (65 px pour 62 disponibles) déborde de façon centrée dans ces
 * marges, sans être coupé (charte : rien n'est coupé à 360 px).
 */
const label = ({ focused, children }: { focused: boolean; children: string }) => (
  <Text
    style={{
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      lineHeight: 16,
      flexShrink: 0,
      color: focused ? colors.primary : colors.muted,
    }}
  >
    {children}
  </Text>
);

/** Barre d'onglets du propriétaire (charte graphique, section Mobile). */
export default function TabsLayout() {
  // Hauteur fixée pour loger l'icône (zone de 33 px) et le libellé (16 px), plus la barre de geste.
  // Par défaut, la barre ne fait que 48 px et le libellé est écrasé.
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarLabel: label,
        // Des filets, pas des ombres.
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 64 + bottom,
          paddingTop: 6,
          paddingBottom: 8 + bottom,
          elevation: 0,
          shadowOpacity: 0,
        },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icon(House) }} />
      <Tabs.Screen name="sites" options={{ title: 'Sites', tabBarIcon: icon(Warehouse) }} />
      <Tabs.Screen name="payments" options={{ title: 'Paiements', tabBarIcon: icon(Wallet) }} />
      <Tabs.Screen name="documents" options={{ title: 'Documents', tabBarIcon: icon(FileText) }} />
      <Tabs.Screen name="account" options={{ title: 'Compte', tabBarIcon: icon(UserRound) }} />
    </Tabs>
  );
}
