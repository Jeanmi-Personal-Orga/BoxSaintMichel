# Rapport W1 — Socle web : connexion, session, menu, choix de la société, composants

Issue #64 · Branche `feat/w1-web-foundation`

Première tâche de la version web, décidée le 10 décembre : le site doit très bien fonctionner avant qu'on reprenne l'app mobile. Les issues web W1 à W13 (#64 à #76) suivent les tâches mobiles O, L et V ; les issues mobiles restent ouvertes.

![Écrans](W1-ecrans.png)

## Critère de fin

> Connexion et déconnexion ; session gardée et renouvelée sans intervention ; retour à la connexion si elle a expiré. Menu de l'espace propriétaire et choix de la société. Composants selon la charte. Affichage correct sur ordinateur (1280 px) et sur téléphone (390 px).

**Atteint.** Un parcours de 20 étapes, joué dans Chromium, passe en entier :

- **Sans session** : renvoi vers la connexion, avec la page demandée gardée pour la suite.
- **Formulaire de connexion** :
  - Les champs vides, l'email incomplet et le mot de passe faux affichent les messages de la charte éditoriale.
  - Une bonne connexion ouvre l'accueil de la société.
  - Les jetons sont invisibles pour la page : aucun cookie `lb_` n'est lisible en JavaScript.
- **Navigation** :
  - Le menu mène aux pages.
  - Changer de société garde la même page.
  - À la visite suivante, la dernière société consultée est reprise.
- **Jeton d'accès expiré** : il est renouvelé sans que l'utilisateur s'en aperçoive.
- **Société d'un autre compte** : la page affiche « Société introuvable ».
- **Largeurs d'écran** :
  - 1440, 768, 390 et 360 px : rien ne déborde.
  - À 768 px, le menu est réduit aux icônes ; à 390 px, il s'ouvre depuis le bouton de l'en-tête.
- **Déconnexion** :
  - Les cookies sont effacés et la session est révoquée côté API.
  - Une page de l'espace demande à nouveau la connexion.
- **Aucune erreur JavaScript** pendant tout le parcours.

## Ce qui a été fait

- **Session sans jeton dans la page.** La connexion passe par `/api/session/login`, sur le serveur Next. Les jetons de l'API sont rangés dans deux cookies `httpOnly`, que le JavaScript de la page ne peut pas lire : un script malveillant injecté dans la page ne pourrait donc pas les voler. La page appelle l'API par le relais `/api/proxy/…` :
  - le relais ajoute le jeton d'accès ;
  - s'il manque ou a expiré, il le renouvelle et rejoue la requête une fois ;
  - il ne laisse jamais passer les routes `/auth/…`.
- **Un seul renouvellement à la fois.** L'API change le jeton de renouvellement à chaque usage. Si un ancien jeton revient, elle ferme toutes les sessions de l'utilisateur, par sécurité. Or une page envoie souvent plusieurs requêtes ensemble, et deux onglets peuvent expirer en même temps. Le relais partage donc un seul renouvellement entre elles. Testé : 5 requêtes simultanées sans jeton d'accès répondent toutes 200, et la session reste ouverte.
- **Protection contre les requêtes venues d'un autre site.** Toute requête qui modifie doit porter l'en-tête `x-loumybox`, qu'un autre site ne peut pas ajouter. Une connexion sans cet en-tête est refusée.
- **Espace de gestion** (`/gestion/<société>/…`) :
  - menu latéral : accueil, sites et box, locataires, demandes, paiements, documents ;
  - choix de la société, toujours visible en haut du menu ;
  - menu de l'utilisateur, avec son compte et la déconnexion ;
  - la page « Mon compte ».
  - Les pages des tâches suivantes affichent « Cette page arrive bientôt », avec le numéro de la tâche.
- **Mise en page selon la largeur** (charte graphique) :
  - menu complet à partir de 1024 px ;
  - réduit aux icônes en dessous ;
  - sur téléphone, un panneau ouvert depuis l'en-tête.
- **Composants de la charte** (shadcn/ui, comme le prévoit la charte technique) : couleurs, polices Inter et Cormorant Garamond, coins arrondis, cartes sans ombre, champs de 44 px, boutons de 40 px.
  - Ajouts : badges des quatre statuts, en-tête de page, champ de formulaire avec son message d'erreur, écrans vide, d'erreur et de chargement.
  - Formats français des montants et des dates.
- **Données** : TanStack Query pour le chargement et le cache, et React Hook Form avec Zod pour les formulaires, avec les mêmes schémas que l'API.

## Erreurs trouvées et corrigées

1. **Mot de passe dans l'adresse de la page.** Si l'on cliquait sur « Se connecter » avant la fin du chargement de la page, le navigateur envoyait seul le formulaire, en GET. L'email et le mot de passe finissaient dans l'adresse, donc dans l'historique et les journaux du serveur. Vérifié en coupant JavaScript : `/connexion?email=a%40b.fr&password=secret123`. Correction en deux temps :
   - le formulaire est en POST ;
   - le bouton reste inactif jusqu'au chargement.
   Après correction, l'adresse reste `/connexion`.
2. **Blocage de tous les utilisateurs par la limite de tentatives.** L'API autorise 10 connexions ou renouvellements par adresse IP en 15 minutes. Via le relais web, toutes les requêtes seraient arrivées avec l'adresse du serveur Next : 10 renouvellements, tous utilisateurs confondus, auraient suffi à bloquer tout le monde. L'API croit maintenant l'en-tête `X-Forwarded-For`, mais seulement quand il vient d'un relais du réseau privé (Traefik, Next, le tunnel). Un visiteur ne peut pas falsifier son adresse en ajoutant cet en-tête lui-même. 2 tests unitaires le vérifient. Les journaux de l'API montrent bien l'adresse du navigateur, pas celle du serveur Next.
3. **Site à moitié sombre.** Les composants shadcn/ui contiennent des styles « mode sombre ». Par défaut, Tailwind les active quand l'ordinateur du visiteur est en mode sombre. Les champs devenaient alors transparents sur fond gris, alors que le reste de la page restait clair. Le mode sombre ne suit plus le système.
4. **Menu sur tablette.** À 768 px, le menu restait complet, alors que la charte le veut réduit aux icônes jusqu'à 1024 px. Corrigé, et ajouté au parcours de test.
5. **Écarts avec la charte dans les composants shadcn** :
   - le voile noir à 50 % est devenu bleu nuit à 40 % ;
   - les ombres des cartes et des champs sont retirées ;
   - les boutons font 40 px et les champs 44 px ;
   - l'élément actif du menu est en bleu pétrole ;
   - le texte des pages vides n'est plus centré sur plusieurs lignes.

## Écart avec la charte technique

La charte prévoit **NextAuth** pour la connexion web. Je ne l'ai pas utilisé :

- **Session en double** : l'API a déjà ses sessions (jeton d'accès de 15 minutes, jeton de renouvellement de 30 jours, révocation), et NextAuth en ajouterait une seconde.
- **Pas de partage du renouvellement** : NextAuth renouvelle le jeton de son côté, sans le partager entre requêtes simultanées. Avec la règle de l'API qui ferme toutes les sessions quand un ancien jeton revient, des déconnexions surprises auraient été probables.
- **Version** : sa version 5, nécessaire avec Next 15, est encore en bêta.

Le relais fait la même chose en environ 150 lignes, testées. Si tu préfères garder NextAuth pour suivre la charte, dis-le-moi. Sinon, je mettrai la charte technique à jour avec la documentation (#8).

## Points d'attention

- **Navigateur seul** : le site tourne en un seul processus Next. C'est le cas sur le Raspberry Pi, et c'est ce qui permet de partager le renouvellement en mémoire. Avec plusieurs copies du site, il faudrait partager ce renouvellement autrement.
- **En production**, le site doit connaître l'adresse interne de l'API (`API_INTERNAL_URL`). Les cookies y sont marqués `Secure`, donc envoyés uniquement en HTTPS.
- **Tests du parcours** : le parcours de ce rapport est un script lancé à la main. W13 (#76) le transformera en tests Playwright lancés à chaque PR.
- **Compte locataire** : un compte sans société voit pour l'instant « L'espace locataire arrive bientôt sur le site » (W11, #74).

## Vérifications

- Lint, format, types et `npm audit` (0 alerte) : OK. Le build de production du site passe.
- Tests unitaires :
  - 51 pour l'API, dont 2 nouveaux pour l'adresse du visiteur ;
  - 4 pour le site (nouveaux) : formats et adresse de retour après connexion ;
  - 16 pour le code partagé et 13 pour l'app mobile.
- Tests d'intégration dans Docker : 142.
- Parcours dans Chromium : 20 étapes sur 20.
- Essais du relais avec `curl` :
  - requête sans en-tête refusée ;
  - mot de passe faux ;
  - connexion ;
  - routes `/auth` bloquées ;
  - renouvellement ;
  - 5 requêtes simultanées ;
  - page protégée sans session.
