import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** Écran avec titre serif, marges de 20 px et 24 px entre les blocs (charte, section Mobile). */
export function Screen({
  title,
  header,
  children,
}: {
  title: string;
  /** Au-dessus du titre (sélecteur de société de l'accueil). */
  header?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <ScrollView contentContainerClassName="gap-6 px-5 pb-8 pt-6">
        {header}
        <Text accessibilityRole="header" className="font-serif text-screen-title text-foreground">
          {title}
        </Text>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Carte : fond blanc, filet fin, aucune ombre. */
export function Card({ children }: { children: ReactNode }) {
  return <View className="gap-4 rounded-card border border-border bg-card p-6">{children}</View>;
}

/** Écran vide : dire pourquoi c'est vide (charte éditoriale). */
export function EmptyState({ text }: { text: string }) {
  return (
    <Card>
      <Text className="font-sans text-body text-muted">{text}</Text>
    </Card>
  );
}
