# Rapport P4 — Relances des impayés (3 niveaux)

Issue #23 · Branche `feat/p4-reminders` (à partir de P3, #82)

**Exemples** : [`docs/exemples/paiements`](../exemples/paiements/README.md). On y trouve :

- les trois relances au format `.eml` ;
- la relance manuelle reçue pour de vrai ;
- les échanges avec l'API (`09-relance-manuelle.json` et `10-relance-trop-tot.json`).

## Critère de fin

> Les relances partent à 5, 15 et 30 jours de retard, une seule fois chacune.

**Atteint.**

- **Tests** : 6 tests d’intégration et 6 tests unitaires.
- **Calendrier** : il suit l'exemple du document Paiements. Pour une échéance le 5 janvier, les relances partent les 10 et 20 janvier, puis le 4 février.

## Ce qui a été fait

- **Tâche « relances »**, chaque jour à 9 h : elle envoie la relance du niveau atteint aux échéances en retard.
  - **Une seule fois par niveau** : c'est garanti par la base, même si deux tâches tournent en même temps.
  - **Rattrapage** : après une interruption, seul le plus haut niveau atteint part. Un locataire à 20 jours de retard reçoit la relance 2, pas les relances 1 et 2 le même jour.
  - **Arrêt** : Loumybox s'arrête au niveau 3.
- **Échec d'envoi** : la relance n'est pas notée, la tâche signale l'échec, et le planificateur la relance la minute suivante. Les relances déjà parties ne repartent pas.
- **Relance manuelle** (`POST /payments/:id/remind`, propriétaire ou gestionnaire) :
  - **Conditions** : seulement sur une échéance en retard, et une par 24 heures pour ne pas harceler le locataire.
  - **Texte** : celui du retard atteint.
  - **Journal** : elle est tracée.
  - **Indépendance** : elle ne remplace pas les relances automatiques.
- **Textes de la charte éditoriale** :
  - **Niveau 1** : « Sauf erreur de notre part… », les moyens de paiement avec la référence de virement, et « Si vous avez déjà payé, ne tenez pas compte de ce message ».
  - **Niveau 2** : le rappel du montant et de la date, et une invitation à contacter la société en cas de difficulté.
  - **Niveau 3** : une demande de régularisation sous 8 jours et les coordonnées de la société, sans menace ni mention de poursuites (vérifié par un test).
- **Expéditeur et réponses** : l'expéditeur est « ABCSCI via Loumybox ». Les réponses vont à la société (`Reply-To`) : à son adresse Loumybox, sinon à celle de son premier propriétaire.
- **Schéma** : la migration `reminder_manual_level` permet plusieurs relances manuelles (niveau 0). Les niveaux 1 à 3 restent uniques par échéance, grâce à un index partiel écrit à la main, comme ceux de la migration `partial_unique_indexes`. La CI vérifie que le schéma et les migrations restent alignés.

## Erreurs trouvées et corrigées

1. **Le schéma empêchait les relances manuelles.** L'index unique (échéance, niveau) n'autorisait qu'une relance par niveau, alors que le document Paiements prévoit que le propriétaire puisse relancer à la main. Corrigé par l'index partiel décrit plus haut.
2. **Un test mal ciblé.** Il comptait tous les emails du locataire, y compris les relances d'échéances créées par les tests précédents. Il filtre maintenant par le mois de l'échéance testée. Le code n'était pas en cause.
3. **Vérification par mutation** :
   - un niveau 1 envoyé en rattrapage fait échouer deux tests ;
   - une relance notée malgré un échec d'envoi fait échouer le test de l'échec.

## Points d'attention

- **Canal** : les relances partent par email seulement. Les notifications sur le téléphone viendront avec l'app mobile.
- **Adresse de réponse** : si la société n'a ni adresse Loumybox ni propriétaire, la relance part sans adresse de réponse et cite seulement le nom de la société. Avant cette correction, elle aurait affiché « ABCSCI : . » ; un test couvre ce cas.
- **Écran** : la relance manuelle sera proposée dans « Suivi des paiements » (W5, la prochaine tâche).

## Vérifications

- Lint, format, types et `npm audit` (0 alerte) : OK.
- Tests unitaires : 66 pour l’API (6 nouveaux), 18 pour le site, 16 pour le code partagé.
- Tests d'intégration : 165 (6 nouveaux), sur `loumybox_test`.
- Essai réel sur la démonstration (Mailpit), puis remise en état par `db:seed`.
