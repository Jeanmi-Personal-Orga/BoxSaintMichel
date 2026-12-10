# Rapport B1 — Projet Expo, onglets, NativeWind et tokens de la charte

Issue #27 · Branche `feat/b1-expo-app`

## Critère de fin

> L'app s'ouvre dans Expo Go avec la barre d'onglets et les couleurs de la charte.

**Prête à être vérifiée sur ton téléphone.** Je n'ai pas de téléphone pour l'ouvrir moi-même dans Expo Go. J'ai vérifié tout ce qui peut l'être sans téléphone :

- L'app se compile pour Android et pour iOS (`expo export`), comme le fait Expo Go au lancement. La CI compile désormais l'app Android à chaque PR.
- `expo-doctor` passe ses 20 contrôles : versions compatibles avec le SDK 58, utilisé par l'Expo Go actuel.
- La version web de l'app a été affichée dans Chrome à 390 px et à 360 px de large : barre d'onglets, couleurs, polices (captures ci-dessous).

**Pour valider le critère** : `cd apps/mobile && npx expo start`, puis scanner le QR code avec Expo Go. La marche à suivre est dans `apps/mobile/README.md`.

![Écrans Accueil, Sites, Compte à 390 px, Documents à 360 px](B1-ecrans.png)

## Ce qui a été fait

- **Expo SDK 58** (React Native 0.88, React 19.3.0), **Expo Router** pour la navigation par fichiers et les onglets.
  - La charte technique dit « navigation par onglets » sans nommer d'outil. Expo Router est le routeur fourni par Expo.
- **NativeWind 4.2.7**, la version stable, avec Tailwind 3 dans l'app mobile ; le site web reste en Tailwind 4.
  - NativeWind 5 (compatible Tailwind 4) n'existe encore qu'en version candidate.
- **Tokens de la charte dans `@loumybox/shared/theme`** : couleurs, statuts, grille de 8 px et coins. C'est la source unique pour le mobile, et plus tard pour le web.
  - Un test vérifie que chaque couleur du code figure bien dans la charte graphique : aucune couleur inventée.
- **Polices de la charte** : Inter (texte) et Cormorant Garamond (titres), chargées avec `expo-font`. L'écran de démarrage reste affiché pendant leur chargement.
- **Barre d'onglets du propriétaire** (charte, section Mobile) : Accueil, Sites, Paiements, Documents, Compte.
  - Icônes lucide au trait de 1,5 px.
  - Onglet actif en bleu pétrole, les autres en gris ardoise.
  - Filet en haut de la barre, sans ombre.
  - Prise en compte de la barre de geste de l'iPhone.
- **Écrans provisoires** : titre en serif et état vide repris de la charte éditoriale. L'accueil montre aussi les quatre badges de statut des box, pour vérifier les couleurs.
- **Composants de départ** : écran, carte, état vide et badge de statut. B3 complétera la bibliothèque.

## Erreurs trouvées et corrigées

1. **Deux copies de React.** Expo exige React 19.3.0 exactement, alors que le site web avait installé 19.3.1. Deux copies cassent React Native (« Invalid hook call »).
   - React est maintenant fixé à 19.3.0 pour tout le dépôt, et il n'en reste qu'une copie.
   - Le site web a été vérifié avec cette version : il tourne et ses tests passent.
2. **Trois alertes moyennes de `npm audit`**, toutes dues à `minimatch` 10 dans `@expo/fingerprint`. Elles sont corrigées en remplaçant les `minimatch` 10 par la version 11.
   - Ma première tentative d'override a fait que npm n'installait plus du tout `@expo/fingerprint`, sans le signaler.
   - J'ai donc régénéré entièrement le fichier de verrouillage, comme en M1.
   - Résultat : 0 alerte, une seule copie de React, et tous les tests passent.
3. **Libellés des onglets coupés.** Je l'ai vu sur les captures et confirmé par des mesures dans Chrome :
   - Par défaut, la barre ne fait que 48 px, et le libellé était écrasé à 9 px de haut. La barre est maintenant plus haute, en tenant compte de la barre de geste.
   - À 360 px, « Documents » était tronqué en « Docume… », alors que la charte veut que rien ne soit coupé à cette largeur. Chaque onglet garde 5 px de marge fixe de chaque côté, que React Navigation ne permet pas de modifier. Le libellé est donc dessiné par l'app, sans troncature : le mot (65 px) dépasse de 1,5 px dans chaque marge, en restant centré.
4. **Faux résultats pendant mes vérifications.** Des captures provenaient d'un vieux cache de Chrome, et certaines commandes avaient échoué à cause de mon shell (zsh). J'ai refait toutes les captures et mesures avec un navigateur sans cache.
5. **Lint** : les fichiers de configuration de Babel, Metro et Tailwind doivent être en CommonJS. `require()` y est autorisé, uniquement dans ces fichiers.

## Points d'attention

- **TypeScript** : Expo SDK 58 recommande TypeScript 6, alors que tout le dépôt est en 5.9. Je l'ai exclu du contrôle d'`expo-doctor`. Passer le dépôt en TypeScript 6 sera une tâche à part.
- **Images Docker** : elles installent aussi les dépendances d'Expo, car elles copient tout le dépôt. La première reconstruction prend environ 3 min.
- **Polices hors ligne** : si elles ne se chargent pas, l'app s'ouvre quand même avec les polices du système.

## Vérifications

- Lint, format, types (dont l'app mobile) et `npm audit` (0 alerte) : OK.
- 16 tests unitaires du paquet partagé, dont les tokens. 40 tests unitaires de l'API.
- 96 tests d'intégration dans Docker. Le site web tourne toujours.
- Compilation Android, iOS et web : OK. `expo-doctor` : 20/20.
