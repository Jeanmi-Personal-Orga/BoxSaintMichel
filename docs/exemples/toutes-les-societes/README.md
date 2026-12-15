# Plusieurs sociétés : page Sociétés et vue « Toutes les sociétés » (W21)

Un même propriétaire peut avoir plusieurs SCI. Dans la démo, Claire Martin est propriétaire d'ABCSCI (Les Box du Moulin) et associée de CFVSCI (Box Saint-Michel). Les maquettes « Web / D / 01 », « D / 02 » et « Navigation / 03 » montrent le sélecteur de l'en-tête sur « Toutes les sociétés ».

## Les règles

| Règle | Pourquoi |
| --- | --- |
| « Toutes les sociétés » prend chaque société dont on est membre, quel que soit le rôle | Un associé voit déjà tout en lecture ; la vue additionne ce qu'il voit société par société |
| Le tableau de bord additionne les box, les loyers et les choses à traiter ; la carte des loyers a un onglet par société | La maquette « D / 01 » : « Toutes les sociétés · ABCSCI · CFVSCI » |
| Le suivi des paiements montre la colonne « Société » à la place de l'échéance | La maquette « D / 02 ». Les filtres et les totaux sont ceux de toutes les sociétés |
| Une échéance, une demande ou une visite d'une autre société s'ouvre dans cette société | Les actions (marquer reçu, relancer, accepter) restent faites dans la société concernée, avec les droits qu'on y a : un associé y voit « Voir », pas « Relancer » |
| Les autres rubriques (sites, locataires, documents) restent par société | Leurs fiches et formulaires appartiennent à une société |
| Page « Sociétés » : adresse email dédiée, siège, sites, box loués et membres de chacune | La maquette « Navigation / 03 ». Le compte bancaire n'y est pas : aucune donnée bancaire pendant la bêta |
| Les invitations en attente ne s'affichent qu'au propriétaire | Lui seul peut inviter ou annuler une invitation |
| « Ajouter une société » ouvre la prise en main d'une nouvelle société, avec « Revenir à mes sociétés » | Le même parcours qu'à l'inscription. On peut le quitter et le reprendre plus tard depuis le tableau de bord |

## Les fichiers (vrais appels sur la démo, Claire Martin)

| Fichier | Ce qu'il montre |
| --- | --- |
| [`1-societes.json`](1-societes.json) | `GET /me/companies` : ABCSCI (propriétaire, 13 box dont 10 loués, aucun autre membre) et CFVSCI (associée, 24 box dont 19 loués, Paul Garnier et deux associés) |
| [`2-tableau-de-bord.json`](2-tableau-de-bord.json) | `GET /me/dashboard` (extrait) : les deux sociétés additionnées, les loyers du mois de chacune (`companies`), et la société de chaque chose à traiter |
| [`3-paiements.json`](3-paiements.json) | `GET /me/payments?limit=4` (extrait) : les totaux des deux sociétés et la `company` de chaque échéance |
