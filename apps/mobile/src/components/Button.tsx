import { colors } from '@loumybox/shared/theme';
import { ActivityIndicator, Pressable, Text } from 'react-native';

type Props = {
  label: string;
  onPress(): void;
  /** Un seul bouton principal par écran (charte) ; les autres sont secondaires. */
  variant?: 'primary' | 'secondary';
  loading?: boolean;
  disabled?: boolean;
};

/** Bouton pleine largeur, 48 px de haut (charte, section Mobile). */
export function Button({ label, onPress, variant = 'primary', loading, disabled }: Props) {
  const primary = variant === 'primary';
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      className={`h-12 w-full flex-row items-center justify-center gap-2 rounded-control ${
        primary
          ? 'bg-primary active:opacity-90'
          : 'border border-border bg-card active:bg-background'
      } ${inactive ? 'opacity-60' : ''}`}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.primaryForeground : colors.primary} />
      ) : null}
      <Text
        className={`font-semibold text-body ${primary ? 'text-primary-foreground' : 'text-foreground'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
