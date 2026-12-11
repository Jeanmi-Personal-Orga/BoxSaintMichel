# Portail locataire

Réponses réelles de l'API locale, le 11 décembre 2026. Le propriétaire de démonstration (Claire Martin, ABCSCI) invite son locataire Thomas Leroy (box A03, « Les Box du Moulin »). Thomas crée son accès et ouvre son espace. Le code « 4719 » a été saisi pour l'occasion : la démonstration n'a pas de code sur A03.

## Fichiers

| Fichier | Contenu |
| --- | --- |
| [`email-invitation-locataire.eml`](email-invitation-locataire.eml) | « ABCSCI vous invite sur Loumybox » : le box, ce que contient l'espace, le lien « Créer mon accès », valable 7 jours. Le lien a servi : il ne marche plus. |
| [`invitation.json`](invitation.json) | `GET /tenant-invitations/:token`, public : ce qu'affiche la page du lien avant de créer un compte. |
| [`leases.json`](leases.json) | `GET /tenant/leases` : le bail, le code d'accès, le propriétaire, le mode de paiement, la prochaine échéance. |
| [`payments.json`](payments.json) | `GET /tenant/payments` : échéances payées, en retard ; `hasReceipt` quand une quittance ou un reçu existe. |
| [`ABCSCI-2026-0002-A03.pdf`](ABCSCI-2026-0002-A03.pdf) | La quittance téléchargée depuis « Paiements » (`GET /tenant/payments/:id/receipt`). |
| [`documents.json`](documents.json) | `GET /tenant/documents` : la quittance émise au téléchargement apparaît aussitôt. |
| [`email-message-locataire.eml`](email-message-locataire.eml) | « Message de Thomas Leroy (box A03) : Badge du portail », reçu par le propriétaire, réponse vers Thomas. |
| [`fiche-locataire-portail.json`](fiche-locataire-portail.json) | La fiche côté propriétaire après coup : `portal: "LINKED"`. |

## Les pages

| Adresse | Rôle |
| --- | --- |
| `/gestion/<société>/locataires/<locataire>` | « Espace locataire » : « Inviter à son espace », puis « Invitation envoyée le … » et « Renvoyer l'invitation », puis « Ouvert ». |
| `/invitation-locataire/<jeton>` | Lisible sans compte. « Créer mon accès » (adresse déjà remplie) ou « J'ai déjà un compte », puis « Ouvrir mon espace locataire ». |
| `/espace` | « Mon box » dès qu'un bail est actif (avant : le suivi de la demande). Code d'accès, prochain loyer et comment le payer, trois dernières quittances, bail et documents, propriétaire, « Mes box » et « Louer un autre box ». |
| `/espace/paiements` | Prochain loyer, mode de paiement et référence, historique avec « Quittance » ou « Reçu ». |
| `/espace/documents` | Bail, état des lieux, quittances, pièces transmises ; un clic télécharge. |
| `/espace/compte` | Coordonnées, locations, téléphone et mode de paiement, « Contacter le propriétaire », « Se déconnecter ». |

## Règles

- **Qui voit quoi** : un compte voit les baux des fiches locataire qui lui sont rattachées, dans toutes les sociétés. Jamais ceux d'un autre locataire, même chez le même propriétaire.
- **Rattachement** : à la demande de location en ligne (déjà en place), ou en acceptant une invitation avec un compte à la même adresse. Le jeton seul ne suffit pas, l'adresse seule non plus.
- **Code d'accès** : donné une fois le bail actif et un premier paiement reçu, comme dans le suivi de la demande. Si le propriétaire n'a pas saisi de code, la page le dit et propose de lui écrire.
- **Documents visibles** : bail, état des lieux, quittances et pièces transmises. Jamais les photos ni les « autres documents » du propriétaire.
- **Message au propriétaire** : rangé dans les emails de la société (entrant, rattaché au box et au locataire), envoyé au propriétaire et aux gestionnaires, réponse vers le locataire.
