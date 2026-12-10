import type { ReactNode } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = { visible: boolean; title: string; onClose(): void; children: ReactNode };

/** Panneau qui monte du bas, pour les choix et actions secondaires (charte, section Mobile). */
export function BottomSheet({ visible, title, onClose, children }: Props) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fermer"
          onPress={onClose}
          className="absolute inset-0 bg-foreground/40"
        />
        {/* Le style NativeWind va sur la vue intérieure : la vue animée n'a que l'animation. */}
        <Animated.View entering={SlideInDown.duration(220)} accessibilityViewIsModal>
          <View
            className="gap-4 rounded-t-sheet bg-card px-5 pt-3"
            style={{ paddingBottom: 24 + bottom }}
          >
            <View className="h-1 w-10 self-center rounded-full bg-border" />
            <Text
              accessibilityRole="header"
              className="font-serif text-section-title text-foreground"
            >
              {title}
            </Text>
            {children}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
