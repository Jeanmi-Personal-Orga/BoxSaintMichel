import { colors, statusSoft } from '@loumybox/shared/theme';
import { Text, View } from 'react-native';

export type BadgeStatus = keyof typeof colors.status;

const LABELS: Record<BadgeStatus, string> = {
  libre: 'Libre',
  occupe: 'Occupé',
  attente: 'En attente',
  impaye: 'Impayé',
};

/** Badge de statut : pastille pleine + texte, fond teinté très léger. */
export function StatusBadge({ status, label }: { status: BadgeStatus; label?: string }) {
  const color = colors.status[status];
  return (
    <View
      className="flex-row items-center gap-2 self-start rounded-full px-3 py-1"
      style={{ backgroundColor: statusSoft(color) }}
    >
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      <Text className="font-medium text-label text-foreground">{label ?? LABELS[status]}</Text>
    </View>
  );
}
