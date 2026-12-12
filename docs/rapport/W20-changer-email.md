# W20 — Changer son adresse email

Branche `feat/w20-changer-email`. Ticket #107. Point « Hors de ce ticket » du rapport compte-propriétaire : l'adresse email s'affichait dans « Paramètres », sans pouvoir la changer.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Depuis Paramètres, un utilisateur demande une nouvelle adresse | « Modifier » sur la ligne Email (propriétaire, gestionnaire, associé), et « Modifier l'adresse email » dans « Compte » pour le locataire. Le mot de passe actuel est demandé |
| Elle ne remplace l'ancienne qu'après confirmation par un lien envoyé à la nouvelle | Lien valable 24 heures, à usage unique. En attendant, « … en attente » s'affiche avec « Annuler », et l'on se connecte toujours avec l'ancienne |

### Détails

- **Base** : table `EmailChange` (migration `20261212220000_email_change`). Jeton stocké haché, comme pour « mot de passe oublié ».
- **API** :
  - `POST /me/email` (202), `DELETE /me/email`, `POST /auth/email/confirm` (sans session : le lien peut s'ouvrir sur un autre appareil). `GET /me` donne `pendingEmail` ;
  - une adresse déjà prise par un autre compte est refusée à la demande, et de nouveau à la confirmation si quelqu'un s'est inscrit avec entre-temps (409) ;
  - à la confirmation, les fiches locataire du compte prennent la nouvelle adresse : relances et quittances y partent.
- **Sécurité** :
  - l'ancienne adresse reçoit « Votre adresse email Loumybox a changé », avec « Remettre mon ancienne adresse » (7 jours). Sans ce lien, une personne qui a changé l'adresse garderait le compte, puisque « mot de passe oublié » écrirait chez elle. Le lien remet l'ancienne adresse et **ferme toutes les sessions** ; il reste à choisir un nouveau mot de passe ;
  - la page `/email/[token]` attend un clic sur « Confirmer » : les messageries qui ouvrent les liens pour les vérifier ne confirment pas à la place de la personne ;
  - 10 demandes par 15 minutes, comme la connexion ; événements `EMAIL_CHANGED` et `EMAIL_CHANGE_REVERTED` dans le journal.
- **Emails** : « Confirmez votre nouvelle adresse email » et « Votre adresse email Loumybox a changé », dans la charte éditoriale.

## Captures

| | |
| --- | --- |
| ![Demande](W20/1-demande.png) | ![En attente](W20/2-en-attente.png) |
| « Modifier l'adresse email » : la nouvelle adresse et le mot de passe actuel | En attente : l'adresse actuelle reste, « Annuler » retire la demande |
| ![Email](W20/3-email-confirmation.png) | ![Lien ouvert](W20/4-lien-ouvert.png) |
| L'email reçu à la nouvelle adresse | Le lien ouvert : rien ne change avant « Confirmer » |
| ![Confirmée](W20/5-confirmee.png) | ![Avis](W20/6-avis-ancienne-adresse.png) |
| Adresse confirmée | L'avis reçu à l'ancienne adresse, avec le lien d'annulation |
| ![Locataire](W20/7-espace-locataire.png) | |
| Espace de Sophie Bernard : « Modifier l'adresse email » | |

Les captures 1 à 3 sont faites sur la démo (Paul Garnier, CFVSCI), puis la demande est annulée. Les captures 4 à 6 utilisent un compte d'essai, pour ne pas changer les adresses de la démo.

## Vérifications

- **Tests en base** : 253, dont 4 nouveaux dans `email-change.db.test.ts` :
  - refus : mauvais mot de passe, sa propre adresse (même en majuscules), adresse d'un autre compte, sans session ;
  - l'adresse ne change qu'au lien ; une nouvelle demande rend l'ancien lien inutile ; lien à usage unique ; la session continue ; la fiche locataire suit ; avis à l'ancienne adresse ; journal ;
  - le lien d'annulation remet l'adresse et ferme les sessions ;
  - demande annulée, lien expiré, adresse prise entre la demande et la confirmation (409, puis le lien sert encore une fois l'adresse libérée).
- **Parcours de bout en bout** : un nouveau test dans `compte.spec.ts`. Il fait la demande depuis « Paramètres », ouvre le lien reçu dans Mailpit et confirme. Il vérifie l'avis reçu à l'ancienne adresse, puis se reconnecte avec la nouvelle. 7 sur 7.
- **Sur la démo** : le parcours complet avec un compte d'essai (`docs/exemples/changer-email`), puis le compte est supprimé.
- **Autres tests, lint, types, Prettier** : propres.

## Points ouverts

- **Adresse d'envoi** : les emails partent de `no-reply@…`, sans adresse de contact. Une adresse d'aide, citée dans l'avis, viendra avec la mise en production.
- **Fiche locataire tenue par le propriétaire** : son adresse suit celle du compte du locataire, comme le téléphone modifié dans « Réglages » de l’espace locataire. Le propriétaire n'est pas prévenu du changement ; il voit la nouvelle adresse sur la fiche.

## Exemples

`docs/exemples/changer-email` : les règles, les vrais appels de l'API, et les deux emails.
