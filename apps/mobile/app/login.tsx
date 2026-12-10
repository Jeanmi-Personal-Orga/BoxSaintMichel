import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  type TextInputInstance,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../src/components/Button';
import { TextField } from '../src/components/TextField';
import { ApiError } from '../src/session/api';
import { type LoginErrors, validateLogin } from '../src/session/login';
import { useSession } from '../src/session/SessionProvider';

export default function LoginScreen() {
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors & { form?: string }>({});
  const [sending, setSending] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    const found = validateLogin(email, password);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSending(true);
    try {
      await signIn(email, password);
      // Connecté : le routeur bascule seul sur les onglets.
    } catch (error) {
      setErrors({
        form:
          error instanceof ApiError && error.code === 'INVALID_CREDENTIALS'
            ? 'Email ou mot de passe incorrect. Vérifiez-les, puis réessayez.'
            : error instanceof ApiError
              ? error.message
              : 'Un problème est survenu de notre côté. Réessayez dans quelques instants.',
      });
      setSending(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-grow gap-6 px-5 pb-6 pt-12"
        >
          <View className="gap-2">
            <Text className="font-serif text-section-title text-primary">Loumybox</Text>
            <Text
              accessibilityRole="header"
              className="font-serif text-screen-title text-foreground"
            >
              Connexion
            </Text>
            <Text className="font-sans text-body text-muted">
              Retrouvez vos sites, vos box et vos loyers.
            </Text>
          </View>

          <View className="gap-4">
            <TextField
              label="Adresse email"
              value={email}
              onChangeText={setEmail}
              error={errors.email}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="username"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              submitBehavior="submit"
            />
            <TextField
              ref={passwordRef}
              label="Mot de passe"
              value={password}
              onChangeText={setPassword}
              error={errors.password}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
            />
            {errors.form ? (
              <Text
                accessibilityLiveRegion="polite"
                className="font-sans text-body text-status-impaye"
              >
                {errors.form}
              </Text>
            ) : null}
          </View>

          {/* Bouton principal fixé en bas, au-dessus de la barre de geste (charte, Mobile). */}
          <View className="mt-auto">
            <Button label="Se connecter" loading={sending} onPress={() => void submit()} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
