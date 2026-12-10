# Application mobile (Expo)

Expo SDK 58, Expo Router (onglets), NativeWind 4 et les tokens de la charte (`@loumybox/shared/theme`).
L'app tourne hors de Docker, car elle doit communiquer avec ton téléphone.

## Ouvrir l'app sur ton téléphone

1. Installe **Expo Go** (App Store ou Google Play), dans sa dernière version : elle lit le SDK 58.
2. Depuis la racine du dépôt :

   ```sh
   npm install
   cd apps/mobile && npx expo start
   ```

3. Scanne le QR code affiché : avec l'appareil photo sur iPhone, avec Expo Go sur Android.
   Le téléphone et l'ordinateur doivent être sur le même Wi-Fi. Sinon : `npx expo start --tunnel`.

Pour voir l'app dans le navigateur, sans téléphone : `npx expo start --web`.

## Se connecter

L'API doit tourner : `docker compose up` à la racine. L'app la cherche toute seule sur
l'ordinateur qui la sert (même adresse que le QR code, port 4000). Pour une autre adresse,
définir `EXPO_PUBLIC_API_URL` (par exemple `http://192.168.1.20:4000`) avant `npx expo start`.

Comptes de démonstration (`npm run db:seed`), mot de passe `demo1234` :

- `proprietaire@demo.loumybox.fr` : propriétaire d'ABCSCI et associée de CFVSCI, pour essayer le
  changement de société ;
- `cfvsci@demo.loumybox.fr` : propriétaire de CFVSCI.

La session est gardée dans le trousseau du téléphone (`expo-secure-store`) : elle survit à la
fermeture de l'app. Le jeton d'accès (15 min) est renouvelé tout seul ; seul un refus du serveur
renvoie à l'écran de connexion. Hors ligne, l'app garde la session et propose de réessayer.

## Organisation

| Chemin               | Contenu                                                                   |
| -------------------- | ------------------------------------------------------------------------- |
| `app/_layout.tsx`    | Polices, écran de démarrage, accès : onglets si connecté, sinon connexion |
| `app/login.tsx`      | Écran de connexion                                                        |
| `app/(tabs)/`        | Onglets du propriétaire : Accueil, Sites, Paiements, Documents, Compte    |
| `src/session/`       | Appels à l'API, jetons, session, société active                           |
| `src/components/`    | Écran, carte, bouton, champ, panneau du bas, sélecteur de société         |
| `tailwind.config.js` | Couleurs, coins, polices et tailles de la charte (mobile)                 |

## Vérifications

| Commande                                            | Effet                                          |
| --------------------------------------------------- | ---------------------------------------------- |
| `npm run typecheck -w apps/mobile`                  | Types                                          |
| `npm test -w apps/mobile`                           | Tests de la session (sans téléphone)           |
| `npx -w apps/mobile expo export --platform android` | Compile l'app comme Expo Go (fait aussi en CI) |
| `npm run doctor -w apps/mobile`                     | Compatibilité des paquets avec le SDK (réseau) |
