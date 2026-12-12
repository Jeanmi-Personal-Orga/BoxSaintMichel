# W18 — Pièces jointes des emails rangés

Branche `feat/w18-pieces-jointes`. Ticket #105. Points ouverts de W12 et E2-E3 : « les pièces jointes ne sont pas encore conservées » (la maquette « Documents et emails » affiche « 1 pièce jointe »).

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Les pièces jointes d'un email reçu sont conservées | Les PDF et les photos de 10 Mo au plus sont gardés, chiffrés, comme documents de la société. Les autres sont nommés sur l'email (« Pièce jointe non gardée : devis.docx ») |
| Ranger l'email range aussi ses pièces jointes parmi les documents | À la réception (email d'un locataire connu) puis à chaque rangement à la main : même box, même site, même locataire. Retiré d'un box, l'email les en retire aussi |

### Détails

- **Réception** : le webhook accepte `attachments: [{ filename, contentType, content }]`, le contenu en base64 : 10 pièces jointes et 25 Mo pour l'email au plus, la limite courante des messageries. Le format est lu dans le fichier : un « PDF » qui n'en est pas un n'est pas gardé.
- **Base** : `Document.emailMessageId` et `Document.fileName`, et `EmailMessage.droppedAttachments` (migration `20261212180000_email_attachments`).
- **Email à ranger** : ses pièces jointes restent sur lui. Elles ne s'ajoutent ni aux documents de la société ni au coffre-fort tant qu'on ne sait pas où elles vont, mais elles se téléchargent depuis l'email.
- **Sécurité** :
  - les pièces jointes sont chiffrées sur le disque, car rien ne dit à la réception si c'est une pièce d'identité ;
  - le nom du fichier est nettoyé (pas de chemin, pas de caractère de contrôle) et ne sert qu'à l'affichage ;
  - l'associé ne voit pas les pièces jointes, comme il ne voit pas les emails.
- **Web** :
  - « 1 pièce jointe » dans la liste des emails et sur la fiche du box ;
  - dans l'email, la liste à télécharger, et les pièces non gardées nommées ;
  - dans les documents du box, le nom du fichier sert de titre, avec « reçu par email ».
- **Démo** : l'email « Attestation d'assurance 2027 » de Sophie Bernard a maintenant son PDF, comme sur la maquette.

## Captures

| | |
| --- | --- |
| ![Liste](W18/1-liste-pieces-jointes.png) | ![Email de Sophie](W18/2-email-avec-piece-jointe.png) |
| « Documents et emails » : « 1 pièce jointe » | L'email de Sophie Bernard et son attestation, rangée dans le box A07 |
| ![À ranger](W18/3-email-a-ranger.png) | ![Rangé](W18/4-email-range.png) |
| Email d'un inconnu, à ranger : la facture est gardée, le devis Word nommé | Rangé dans le box A01 : la facture le suit (« 1 document, 1 email ») |
| ![Documents du box](W18/5-documents-du-box.png) | |
| Fiche du box A01 : la facture parmi les documents | |

## Vérifications

- **Tests en base** : 243, dont 3 nouveaux dans `emails.db.test.ts` :
  - gardées, notées, rangées dans le box et chez le locataire, chiffrées puis rendues telles quelles ; l'associé n'y a pas accès ; une seconde livraison ne garde rien deux fois ;
  - email à ranger : rien parmi les documents ni dans le coffre-fort ; rangé, puis retiré d'un box ;
  - pièce jointe illisible refusée, sans rien écrire.
- **Tests unitaires** : 2 nouveaux (`emails/attachments.test.ts`) sur le nom du fichier et le tri par contenu et par taille.
- **Parcours de bout en bout** : 5 sur 5. Le parcours des emails reçoit une photo et un tableur, télécharge la photo depuis l'email et la retrouve parmi les documents du box.
- **Sur la démo** : la facture d'une serrurerie inconnue, reçue, rangée à la main dans le box A01 (`docs/exemples/pieces-jointes`).
- **Autres tests, lint, types, Prettier** : propres.

## Points ouverts

- **Type du document** : les pièces jointes sont rangées en « autre document ». Le propriétaire ne peut pas encore changer le type d'un document (par exemple en « attestation d'assurance »). Cela irait avec une modification des documents, qui n'existe pas encore.
- **Relais du service d'emails** : le format `attachments` est le nôtre. Le petit relais vers le service choisi en production devra le produire (même remarque que W12).

## Exemples

`docs/exemples/pieces-jointes` : les règles, les vrais appels de l'API pas à pas, et la facture fictive envoyée.
