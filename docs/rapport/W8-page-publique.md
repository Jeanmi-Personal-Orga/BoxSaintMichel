# W8 — Page publique d'un site et demande de location

Branche `feat/w8-page-publique`, partie de `main` après la fusion de W7 (#87). Ticket #71.

## Ce qui a été fait

### Site web

| Page | Comportement |
| --- | --- |
| `/sites/<slug>` | Maquette « Web / E / 01 – Page publique ». En-tête du site (« par Loumybox », Les box, Accès, Espace locataire). Adresse et mode, surfaces et fourchette de prix calculées sur les box libres. Grille des box libres, puis la fiche du box choisi : prix, surface, dépôt, réservation, « Demander ce box » (ou « Louer ce box » en location directe). Rendue par le serveur, avec un titre et une description pour les moteurs de recherche. |
| `/sites/<slug>/demande` | Maquettes « E / 02, 03, 05, 06 ». Indicateur d'étapes et carte « Votre demande » (loyer, dépôt, à régler à l'entrée). 1. Votre box : date d'entrée et usage. 2. Votre compte : création sur place, ou coordonnées si l'on est connecté. 3. Paiement. Puis « Demande envoyée » et la suite : réponse avant telle date, bail, paiement et code. |
| `/mot-de-passe-oublie`, `/mot-de-passe/<jeton>` | Mot de passe oublié et nouveau mot de passe. Lien « Mot de passe oublié ? » sur la connexion. |
| Demandes (propriétaire) | Le panneau d'une demande montre l'entrée souhaitée et l'usage du box. |

- **Création de compte dans le tunnel** : prénom, nom, email, téléphone, mot de passe et confirmation. Les règles se cochent pendant la saisie (8 caractères, un chiffre, identiques), et les conditions d'utilisation doivent être acceptées.
- **« Déjà un compte ? Se connecter »** ramène à l'étape 2 de la même demande.
- **La saisie survit** à un rechargement et à la connexion. Le nom et le téléphone sont repris pour une autre demande.

### API

- `Application.desiredStartDate` et `Application.usage`, acceptés par `POST /public/sites/:slug/applications`. Une date passée est refusée sous le champ. Les deux champs sont renvoyés au propriétaire.
- `POST /auth/password/forgot` et `POST /auth/password/reset`, avec la table `PasswordReset` : lien d'une heure, à usage unique, qui remplace les précédents et ferme toutes les sessions.
  - La réponse ne révèle pas si l'adresse a un compte.
  - Ces routes ont la même limite que la connexion. Le changement est tracé dans le journal (`PASSWORD_RESET`).
- Email « Changer votre mot de passe Loumybox ».

## Captures

| Maquette | Site |
| --- | --- |
| ![maquette](W8/maquette-page-publique.png) | ![page publique](W8/page-publique.png) |
| ![maquette compte](W8/maquette-compte.png) | ![compte](W8/2-compte.png) |

Autres : [votre box](W8/1-votre-box.png), [paiement](W8/3-paiement.png), [demande envoyée](W8/4-envoyee.png), [téléphone](W8/telephone.png), [nouveau mot de passe](W8/nouveau-mot-de-passe.png).

Écarts voulus avec la maquette :

- **Trois étapes, pas quatre** : « Vos documents » (pièce d'identité, RIB, encadré RGPD) arrive avec les pièces du candidat (W9, V3). L'API n'a pas encore de route pour déposer une pièce depuis le tunnel.
- **Pas de photo du site ni de bandeau « Accès 7j/7, portail à code… »** : ni photo servie, ni horaires dans les données. La description du site, saisie par le propriétaire, va sous « Accès ».
- **Pas de « Demander une visite »** : avec V6 (#49).
- **Box libres seulement dans la grille**, sans les box occupés grisés : la spécification ne montre que les box libres sur la page publique.
- **Pas de hauteur ni de dimensions**, absentes du modèle : la surface seule.
- **« Réponse sous 7 jours »** au lieu de « 48 h » : c'est la durée réelle d'une demande (`APPLICATION_TTL_DAYS`). Le nom de la société remplace celui du gérant.
- **Prélèvement SEPA affiché mais indisponible** (« Bientôt disponible ») : pendant la bêta, l'API le refuse et aucune donnée bancaire n'est demandée.
- **Bouton final « Retour à Box Saint-Michel »** au lieu de « Suivre ma demande » : le suivi arrive avec l'espace candidat (W9).

## Documentation et exemples

- [`docs/exemples/page-publique/README.md`](../exemples/page-publique/README.md) : pages, étapes, règles.
- **Exemples** : 6 réponses JSON réelles (site, box libres, demande envoyée, date passée, box plus libre, vue du propriétaire) et 2 emails (`.eml`) : nouvelle demande au propriétaire, mot de passe oublié.
- **Spécification de l'API** : routes du mot de passe, champs de la demande.

## Vérifications

- **Tests d'intégration** : 185 réussis, dont 5 nouveaux.
  - Mot de passe : adresse inconnue sans email ; lien qui change le mot de passe une fois et ferme les sessions ; lien remplacé ou expiré refusé.
  - Demande : date et usage gardés et vus du propriétaire ; date passée refusée sans bloquer le box.
- **Tests unitaires** :
  - Web : 41, dont la fourchette de prix, les surfaces, les textes selon le mode et le retour vers une demande.
  - API : 83.
- **Parcours dans Chromium, 13 étapes** :
  - Page publique (17 box libres) et choix d'un box. Étape 1 avec date et usage.
  - Étape 2 : règles du mot de passe et conditions vérifiées, puis compte créé. Rechargement à l'étape 3, la saisie est gardée.
  - Chèque à l'ordre de CFVSCI, puis demande envoyée. Le box disparaît de la page, et une adresse vers un box pris affiche « Ce box n'est plus disponible ».
  - Connecté, l'étape 2 reprend le téléphone. Pas de débordement sur téléphone.
  - Mot de passe oublié, lien reçu dans Mailpit, nouveau mot de passe ; le lien réutilisé est refusé, et la connexion passe avec le nouveau mot de passe.
- **Lint, typecheck, prettier** : propres.
- **Base de démonstration** : les comptes et demandes créés pour les essais sont supprimés, et les box sont libres de nouveau.

## Erreurs rencontrées et corrections

1. **Erreur 500 sur le détail d'une demande** : la date d'entrée était convertie deux fois (chaîne au lieu de date). La conversion ne s'applique plus qu'à une date ; un test d'intégration le couvre.
2. **Chemin du détail d'erreur** : `['desiredStartDate']` au lieu de `'desiredStartDate'`, le format du reste de l'API. Corrigé avant les tests.
3. **Lint** : variable inutilisée (confirmation du mot de passe) et espace insécable écrit tel quel dans un test.
4. **Téléphone non repris** pour une seconde demande : il n'est pas enregistré sur le compte, car `PATCH /me` n'existe pas encore. Le nom et le téléphone sont gardés dans l'onglet.
5. **Parcours** : deux échecs venaient du script, pas du site.
   - Le champ email a été rempli avant que la page « mot de passe oublié » ne remplace la connexion, qui a le même libellé.
   - Une connexion a été tentée pendant la première compilation de la page.

## Points ouverts

- **Étape « Vos documents » du tunnel** et route de dépôt des pièces : avec W9 et V3.
- **« Suivre ma demande »** : avec l'espace candidat (W9).
- **Photo du site, horaires et équipements** sur la page publique : à ajouter aux réglages du site.
- **`PATCH /me`** (nom, téléphone, mot de passe) : prévu par la spécification, pas encore fait.
- **Adresse de la démonstration** : « [figma] Adresse du site » dans les données d'exemple, d'avant W8.
- **Lien des conditions d'utilisation** : avec V1 (#44).
