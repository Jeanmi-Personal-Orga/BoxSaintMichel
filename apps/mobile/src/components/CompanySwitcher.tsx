import { ROLE_LABELS } from '@loumybox/shared';
import { colors } from '@loumybox/shared/theme';
import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSession } from '../session/SessionProvider';
import { BottomSheet } from './BottomSheet';

/** Sélecteur de société, en haut de l'écran d'accueil ; la liste s'ouvre en panneau du bas. */
export function CompanySwitcher() {
  const { me, company, selectCompany } = useSession();
  const [open, setOpen] = useState(false);
  if (!me || !company) return null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Société : ${company.name}`}
        accessibilityHint="Changer de société"
        onPress={() => setOpen(true)}
        className="min-h-11 flex-row items-center gap-2 self-start"
      >
        <Text className="font-semibold text-subtitle text-foreground">{company.name}</Text>
        <ChevronDown size={20} strokeWidth={1.5} color={colors.foreground} />
      </Pressable>

      <BottomSheet visible={open} title="Choisir une société" onClose={() => setOpen(false)}>
        <View>
          {me.companies.map((item) => {
            const active = item.id === company.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => {
                  selectCompany(item.id);
                  setOpen(false);
                }}
                className="min-h-14 flex-row items-center justify-between gap-4 border-b border-border py-2 active:bg-background"
              >
                <View className="flex-1">
                  <Text className="font-medium text-body text-foreground">{item.name}</Text>
                  <Text className="font-sans text-label text-muted">{ROLE_LABELS[item.role]}</Text>
                </View>
                {active ? <Check size={22} strokeWidth={1.5} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}
