# Emails rangés

Réponses réelles de l'API locale, le 11 décembre 2026, sur la société de démonstration ABCSCI (adresse dédiée `abcsci@loumybox.fr`). Trois emails de la démo arrivent par la réception : Thomas Leroy, Sophie Bernard et un assureur. Le seed les crée aussi. Un quatrième arrive d'une adresse inconnue, la propriétaire le range à la main, puis répond à Thomas.

## Fichiers

| Fichier | Contenu |
| --- | --- |
| [`1-reception-requete.json`](1-reception-requete.json) | Ce que le service d'emails envoie à `POST /webhooks/inbound-email` (avec l'en-tête `x-loumybox-secret`). |
| [`1-reception-reponse.json`](1-reception-reponse.json) | 202 : expéditeur inconnu, ni locataire ni box, l'email est « à ranger ». |
| [`2-ranger.json`](2-ranger.json) | `PATCH /companies/:id/emails/:id` : rangé dans le box A03 et chez Thomas Leroy. |
| [`3-repondre.json`](3-repondre.json) | `POST /companies/:id/emails` en réponse : envoyé au nom d'ABCSCI, rangé dans le box A03. |
| [`email-reponse.eml`](email-reponse.eml) | L'email reçu par Thomas : « ABCSCI via Loumybox », réponse vers `abcsci@loumybox.fr`. |
| [`4-liste-box.json`](4-liste-box.json) | `GET /companies/:id/emails?unitId=…` : les emails du box A03, reçus et envoyés. |
| [`5-coffre-fort.json`](5-coffre-fort.json) | `GET /companies/:id/vault` : documents et emails par site et box, emails à ranger. |

## La page

`/gestion/<société>/documents`, « Documents et emails » (maquette « Web / Navigation / 02 ») :

- **adresse dédiée** de la société, avec « Copier » ;
- **coffre-fort** : la société, ses sites, chaque box avec son locataire et ce qui y est rangé ; un clic filtre les emails ;
- **emails** : « Tous », « Reçus », « Envoyés », « À ranger », un locataire, une recherche ; colonnes « De · à », « Objet », « Rangé dans » ;
- **un email** : texte complet, « Rangé dans » (box et locataire, modifiables), « Répondre » ;
- **« Écrire à un locataire »** en haut de la page.

Les filtres sont dans l'adresse : `?box=`, `?site=`, `?locataire=`, `?sens=recus|envoyes`, `?ranger=1`, `?email=`. Les fiches du box et du locataire ont un bouton « Emails » qui y mène.

## Règles

- **Rangement automatique** : un email reçu d'un locataire connu de la société est rangé chez lui, et dans son box s'il n'en loue qu'un. Sinon, il est « à ranger ».
- **Emails envoyés rangés** : quittances et reçus, relances, réponse aux demandes (acceptée, refusée), invitation à l'espace locataire, emails écrits depuis la page, messages du locataire depuis son espace (reçus).
- **Accès** : propriétaire et gestionnaires. L'associé voit le coffre-fort, sans les emails.
- **Réception** : protégée par un secret partagé ; un même `messageId` n'est rangé qu'une fois.
