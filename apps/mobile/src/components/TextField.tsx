import { colors } from '@loumybox/shared/theme';
import type { Ref } from 'react';
import { Text, TextInput, type TextInputInstance, type TextInputProps, View } from 'react-native';

type Props = TextInputProps & {
  label: string;
  error?: string | null;
  ref?: Ref<TextInputInstance>;
};

/** Champ de formulaire : libellé au-dessus, message d'erreur dessous (charte, Formulaires). */
export function TextField({ label, error, ref, ...input }: Props) {
  return (
    <View className="gap-2">
      <Text className="font-medium text-label text-foreground">{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        className={`h-12 rounded-control border bg-card px-4 font-sans text-body text-foreground ${
          error ? 'border-status-impaye' : 'border-border focus:border-primary'
        }`}
        {...input}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" className="font-sans text-label text-status-impaye">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
