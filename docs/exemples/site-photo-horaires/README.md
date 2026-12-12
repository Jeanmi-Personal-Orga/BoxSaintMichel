# Photo, horaires et équipements du site (W19)

La maquette de la page publique (« Web / E / 01 ») montre une grande photo du site et, en dessous, une rangée d'atouts : « Accès 7j/7, de 7h à 21h », « Portail à code individuel », « Visites sur rendez-vous », « Sans engagement, préavis d'un mois ». Sur l'espace locataire, la carte du code d'accès montre « 7j/7 · 6h – 22h ». Le propriétaire règle tout cela dans « Modifier le site ».

## Les règles

| Règle | Pourquoi |
| --- | --- |
| Jours : 7j/7, du lundi au samedi, du lundi au vendredi, ou non précisés | Les cas courants des sites de box. Non précisés : rien ne s'affiche, plutôt qu'une information fausse |
| Heures : l'ouverture et la fermeture, ou aucune des deux (accès 24h/24) | Une seule heure ne veut rien dire. La fermeture doit venir après l'ouverture |
| Équipements : six cases, sans doublon | Ce que les locataires demandent avant de louer. Une liste fixe se traduit et s'affiche avec une icône |
| Photo : JPEG, PNG ou WebP, 10 Mo au plus | Les formats des téléphones et des appareils photo. Le format est lu dans le fichier : un PDF renommé est refusé (415) |
| La photo est réencodée : JPEG, 1 920 px au plus, sans métadonnées | Une photo de téléphone porte la date, l'appareil et la **position GPS** de la prise de vue. Elle pèse aussi souvent plusieurs Mo. La page publique ne doit montrer que l'image |
| La photo publique n'existe que si le site est public | Une page non publiée ne laisse rien voir, pas même sa photo |
| Son adresse change avec la photo (`?v=…`) | Elle est gardée un jour en cache par les navigateurs. Une nouvelle photo a une nouvelle adresse et s'affiche tout de suite |

## Les fichiers (vrais appels sur la démo, Les Box du Moulin)

| Fichier | Ce qu'il montre |
| --- | --- |
| [`1-horaires-equipements.txt`](1-horaires-equipements.txt) | `PATCH …/sites/:siteId` : une heure sans l'autre (400), une fermeture avant l'ouverture (400), puis des horaires et des équipements valides (le doublon est retiré). Un PDF envoyé comme photo (415). Ce que reçoit Sophie Bernard sous son code d'accès (`GET /tenant/leases`) |
| [`photo-envoyee.jpg`](photo-envoyee.jpg) | La photo envoyée : 4 032 × 3 024 px, avec l'appareil, la date et la position GPS dans ses métadonnées |
| [`2-photo-reponse.json`](2-photo-reponse.json) | `PUT …/sites/:siteId/photo` (le corps est l'image) : le site, avec sa photo |
| [`photo-gardee.jpg`](photo-gardee.jpg) | La photo gardée, telle que la page publique la sert : 1 920 × 1 440 px, plus légère, sans métadonnées |
| [`metadonnees.txt`](metadonnees.txt) | Les deux photos comparées : taille, poids, métadonnées |
| [`3-page-publique.json`](3-page-publique.json) | `GET /public/sites/les-box-du-moulin` : `photoUrl`, `access` et `amenities`, ce que la page publique affiche |

## Les textes affichés

Ils viennent de `@loumybox/shared`, les mêmes pour le web et plus tard le mobile :

| Réglage | Page publique (`accessText`) | Carte du code (`accessShortText`) |
| --- | --- | --- |
| 7j/7, 07:00 – 21:00 | Accès 7j/7, de 7h à 21h | 7j/7 · 7h – 21h |
| Du lundi au samedi, 08:30 – 19:00 | Accès du lundi au samedi, de 8h30 à 19h | Lun – sam · 8h30 – 19h |
| 7j/7, sans heures | Accès 7j/7, 24h/24 | 7j/7 · 24h/24 |
