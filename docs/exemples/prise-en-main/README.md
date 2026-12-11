# Prise en main : exemples

Le parcours d'un nouveau propriétaire, Julien Marchand, sur l'API locale (le 11 décembre 2026) : compte, société « ABCSCI Moulin », site « Les Box du Moulin », import de 13 box, invitation d'une associée, fin de la prise en main. Les réponses sont réelles ; seuls les identifiants changent d'un essai à l'autre.

## Fichiers

| Fichier | Contenu |
| --- | --- |
| [`Box_du_Moulin.xlsx`](Box_du_Moulin.xlsx) | Le fichier Excel du propriétaire : 13 box, colonnes « Numéro », « Surface (m²) », « Loyer (€) », « Locataire ». La colonne « Locataire » n'est pas lue. |
| [`box-avec-erreurs.csv`](box-avec-erreurs.csv) | Un CSV d'Excel (`;`) avec une référence en double, un loyer illisible et un loyer manquant. |
| [`api/1-apres-la-societe.json`](api/1-apres-la-societe.json) | `GET …/onboarding` juste après `POST /companies` : étape `SITE`. |
| [`api/2-apres-le-site.json`](api/2-apres-le-site.json) | Après `POST …/sites` : étape `UNITS`, le site est rappelé. |
| [`api/3-apercu-import.json`](api/3-apercu-import.json) | `POST …/units/import?dryRun=1` avec `Box_du_Moulin.xlsx` : 13 box, 3 colonnes reconnues, rien n'est créé. |
| [`api/3b-apercu-avec-erreurs.json`](api/3b-apercu-avec-erreurs.json) | Le même aperçu avec `box-avec-erreurs.csv` : 2 box retenus, 3 lignes ignorées avec leur raison. |
| [`api/4-import.json`](api/4-import.json) | L'import réel (201) ; les 2 premiers box seulement, pour la lisibilité. |
| [`api/5-apres-les-box.json`](api/5-apres-les-box.json) | Étape `PARTNERS`, `unitCount` à 13. |
| [`api/6-terminee.json`](api/6-terminee.json) | `POST …/onboarding/complete` : étape `DONE`, date de fin, l'invitation envoyée. |
| [`api/7-me.json`](api/7-me.json) | `GET /me` : `onboardedAt` sur la société. |
| [`email-invitation-associe.eml`](email-invitation-associe.eml) | L'email reçu par l'associée (capturé dans Mailpit), avec le lien `/invitations/<jeton>`. |

## Les quatre étapes

Le compte est créé avant (`/inscription`) ; la page `/gestion/prise-en-main?societe=<id>` enchaîne ensuite :

| Étape | Écran | Appel | Faite quand |
| --- | --- | --- | --- |
| 1. Votre société | Nom, forme juridique, SIRET facultatif | `POST /companies` (puis `PATCH` au retour) | La société existe. |
| 2. Votre premier site | Nom, adresse, mode de location | `POST …/sites` (puis `PATCH` au retour) | La société a un site. |
| 3. Vos box | Fichier Excel ou CSV : aperçu, puis import ; ou saisie à la main | `POST …/units/import?dryRun=1`, puis sans `dryRun` ; ou `POST …/units` | La société a au moins un box. |
| 4. Vos associés | Email et rôle (associé ou gestionnaire), invitations envoyées | `POST …/invitations`, `DELETE …/invitations/:id` | Le propriétaire clique « Terminer » ou « Passer cette étape » : `POST …/onboarding/complete`. |

## Reprendre là où l'on s'est arrêté

L'étape vient de ce qui existe déjà en base, pas du navigateur : on reprend au même endroit après un rechargement, une déconnexion ou sur un autre ordinateur.

- **`GET /companies/:companyId/onboarding`** (propriétaire) renvoie `step` : `SITE`, `UNITS`, `PARTNERS` ou `DONE`.
- **`GET /me`** donne `onboardedAt` pour chaque société : `null` tant que la prise en main n'est pas finie.
- **En arrivant sur `/gestion`**, un compte sans société (hors locataire) commence la prise en main. Un propriétaire dont une société n'est pas finie y reprend.
- **Ouverte à la main**, la page d'une société non finie affiche « Reprendre la prise en main » sur le tableau de bord.
- **Les sociétés créées avant W7** sont marquées comme finies par la migration.

## Aperçu de l'import (`dryRun`)

Le fichier est lu comme pour l'import, avec les mêmes contrôles (colonnes, nombres, doublons dans le fichier, box déjà sur le site), mais rien n'est écrit. La réponse :

| Champ | Sens | Sur la page |
| --- | --- | --- |
| `columns` | Colonnes reconnues, dans l'ordre du fichier | « 13 lignes · 3 colonnes reconnues : référence, surface, loyer » |
| `units` | Box qui seraient créés : ligne, référence, surface, loyer et dépôt en centimes | Tableau des 4 premiers, puis « et 9 autres box » ; bouton « Importer les 13 box » |
| `errors` | Lignes ignorées avec leur raison | « 3 lignes ignorées » et la liste |

## L'invitation

Le lien de l'email ouvre `/invitations/<jeton>`. Sans session, on passe d'abord par la connexion, ou par « Créer un compte ». Les deux ramènent à l'invitation. « Accepter l'invitation » appelle `POST /invitations/:token/accept` et ouvre la société. Le compte doit avoir l'adresse invitée. Sinon, l'API répond avec un message clair et « Changer de compte » permet de se reconnecter.
