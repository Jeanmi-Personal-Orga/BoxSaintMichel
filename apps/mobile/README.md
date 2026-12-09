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

Quand l'app appellera l'API (B2), définir `EXPO_PUBLIC_API_URL` = l'adresse IP locale de
l'ordinateur, port 4000 (par exemple `http://192.168.1.20:4000`).

## Organisation

| Chemin               | Contenu                                                                |
| -------------------- | ---------------------------------------------------------------------- |
| `app/_layout.tsx`    | Polices de la charte (Inter, Cormorant Garamond), écran de démarrage   |
| `app/(tabs)/`        | Onglets du propriétaire : Accueil, Sites, Paiements, Documents, Compte |
| `src/components/`    | Écran, carte, état vide, badge de statut                               |
| `tailwind.config.js` | Couleurs, coins, polices et tailles de la charte (mobile)              |

## Vérifications

| Commande                                            | Effet                                          |
| --------------------------------------------------- | ---------------------------------------------- |
| `npm run typecheck -w apps/mobile`                  | Types                                          |
| `npx -w apps/mobile expo export --platform android` | Compile l'app comme Expo Go (fait aussi en CI) |
| `npm run doctor -w apps/mobile`                     | Compatibilité des paquets avec le SDK (réseau) |
