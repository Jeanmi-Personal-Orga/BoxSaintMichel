# Pièces jointes des emails rangés (W18)

Les pièces jointes d'un email reçu sur l'adresse de la société (`abcsci@loumybox.fr`) sont gardées. Quand l'email est rangé dans un box ou chez un locataire, elles rejoignent ses documents. La maquette « Documents et emails » annonçait déjà « 1 pièce jointe ».

## Les règles

| Règle | Pourquoi |
| --- | --- |
| Gardées : les PDF et les photos (JPEG, PNG, WebP) de 10 Mo au plus | Les mêmes formats que les autres documents. Le format est lu dans le fichier, pas dans son nom |
| Les autres (Word, tableur, fichier trop lourd) sont nommées sur l'email | Le propriétaire sait qu'il manque une pièce et peut demander un autre format |
| Rangées avec l'email : même box, même site, même locataire | Ranger l'email range ses pièces jointes. Le retirer d'un box les en retire aussi |
| Email à ranger : elles restent sur lui | Elles ne s'ajoutent pas aux documents de la société tant qu'on ne sait pas à qui elles sont |
| Chiffrées sur le disque | Une pièce jointe peut être une pièce d'identité ou un RIB, et rien ne permet de le savoir à la réception |
| L'associé ne les voit pas | Les emails sont réservés au propriétaire et au gestionnaire |
| Un même email livré deux fois n'est gardé qu'une fois | Le service d'emails renvoie parfois un message |

## Le scénario (vrais appels sur la démo)

Une serrurerie, inconnue de Loumybox, envoie sa facture pour la porte du box A01, et un devis en Word.

| Fichier | Étape |
| --- | --- |
| [`1-reception-requete.json`](1-reception-requete.json) | Ce que le service d'emails envoie à `POST /webhooks/inbound-email`, avec les deux pièces jointes en base64 |
| [`1-reception-reponse.json`](1-reception-reponse.json) | 202 : à ranger (expéditeur inconnu), 1 pièce jointe gardée, le devis Word nommé dans `droppedAttachments` |
| [`2-detail-a-ranger.json`](2-detail-a-ranger.json) | `GET …/emails/:emailId` : l'email, sa pièce jointe et celle non gardée |
| [`2b-documents-avant-rangement.json`](2b-documents-avant-rangement.json) | `GET …/documents` : la facture n'est pas encore parmi les documents de la société |
| [`3-ranger-reponse.json`](3-ranger-reponse.json) | `PATCH …/emails/:emailId` avec le box A01 : l'email est rangé |
| [`4-documents-du-box.json`](4-documents-du-box.json) | `GET …/documents?unitId=…` : la facture est parmi les documents du box A01, avec son nom et son site |
| [`5-email-sophie-demo.json`](5-email-sophie-demo.json) | L'email « Attestation d'assurance 2027 » de Sophie Bernard, dans la démo : sa pièce jointe, rangée d'office dans le box A07 |
| [`facture-exemple.pdf`](facture-exemple.pdf) | La facture fictive envoyée en pièce jointe |
| [Captures](../../rapport/W18) | La liste, l'email à ranger, le rangement, les documents du box |
