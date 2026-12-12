# W19 — Photo, horaires et équipements du site

Branche `feat/w19-site-photo-horaires`. Ticket #106. Points ouverts de la page publique (W6) : la maquette « Web / E / 01 » montre une photo du site et ses atouts (« Accès 7j/7, de 7h à 21h », « Portail à code individuel »…), et la carte du code d'accès du locataire ses horaires (« 7j/7 · 6h – 22h »). Le champ `photoKey` existait mais rien ne permettait d'envoyer une photo.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Le propriétaire envoie, change ou retire la photo du site | Dans « Modifier le site », envoyée dès qu'elle est choisie, avec un aperçu |
| La photo est sûre et légère | Réencodée en JPEG, 1 920 px au plus, tournée selon l'appareil, **sans métadonnées** (date, appareil, position GPS). Un PDF renommé est refusé |
| Horaires d'accès et équipements | Jours (7j/7, lundi – samedi, lundi – vendredi), ouverture et fermeture (vides : 24h/24), six équipements à cocher |
| La page publique les montre | La photo en tête, puis la rangée d'atouts de la maquette : horaires, équipements, « Visites sur rendez-vous » si les visites sont ouvertes, « Sans engagement, préavis d'un mois » |
| Le locataire voit les horaires | Sous son code d'accès : « 7j/7 · 6h – 22h » |

### Détails

- **Base** : `Site.accessDays`, `accessOpensAt`, `accessClosesAt`, `amenities`, et les énumérations `SiteAccessDays` et `SiteAmenity` (migration `20261212200000_site_access_amenities`).
- **API** :
  - `PATCH …/sites/:siteId` accepte les horaires et les équipements. Les deux heures ou aucune, la fermeture après l'ouverture, les doublons retirés ;
  - `PUT`, `DELETE` et `GET …/sites/:siteId/photo` (le corps du `PUT` est l'image, 10 Mo au plus). L'ancienne photo est effacée du disque ;
  - `GET /public/sites/:publicSlug` renvoie `photoUrl`, `access` et `amenities`. `GET /public/sites/:publicSlug/photo` sert la photo d'un site public, gardée un jour en cache ; `?v=` change avec la photo.
  - `GET /tenant/leases` donne `unit.site.access`.
- **Traitement de l'image** : `sharp`, déjà utilisé par Next, devient une dépendance de l'API (`sites/presentation.ts`). Les images de plus de 50 millions de pixels sont refusées, pour ne pas épuiser la mémoire du serveur.
- **Textes** : `accessText` (« Accès 7j/7, de 7h à 21h ») et `accessShortText` (« 7j/7 · 6h – 22h ») dans `@loumybox/shared`, prêts pour le mobile.
- **Démo** : Box Saint-Michel 7j/7 de 7h à 21h avec portail à code, comme la maquette de la page publique. Les Box du Moulin 7j/7 de 6h à 22h, comme la carte du code de Sophie Bernard. Les deux sites ont une illustration aux couleurs de la charte, en attendant de vraies photos.

## Captures

| | |
| --- | --- |
| ![Page publique](W19/1-page-publique.png) | ![Photo](W19/2-reglages-photo.png) |
| Page publique de Box Saint-Michel : la photo et les atouts | « Modifier le site » : la photo, son aperçu, « Changer la photo » et « Retirer » |
| ![Horaires et équipements](W19/3-reglages-horaires-equipements.png) | ![Code d'accès](W19/4-code-acces-horaires.png) |
| Horaires d'accès et équipements | Espace de Sophie Bernard : « 7j/7 · 6h – 22h » sous le code |

## Vérifications

- **Tests en base** : 249, dont 6 nouveaux dans `site-presentation.db.test.ts` :
  - horaires refusés (une heure seule, fermeture avant l'ouverture), associé refusé (403), doublons retirés ;
  - horaires transmis au locataire, puis effacés ;
  - photo refusée (PDF, fichier illisible, associé) ; une photo de 3 000 × 2 000 px avec métadonnées devient un JPEG de 1 920 × 1 280 px sans métadonnées ; remplacée (l'ancienne effacée) puis retirée ;
  - photo publique seulement quand le site est public.
- **Tests unitaires** : 2 nouveaux (`packages/shared/src/sites.test.ts`) sur les textes des horaires et la validation.
- **Parcours de bout en bout** : un nouveau test dans le parcours du propriétaire. Il envoie une photo, règle les horaires et deux équipements, puis vérifie la page publique : les atouts et la photo, bien chargée. 6 sur 6.
- **Sur la démo** : une photo de téléphone de 4 032 × 3 024 px avec position GPS, envoyée pour Les Box du Moulin, est gardée en 1 920 × 1 440 px sans métadonnées (`docs/exemples/site-photo-horaires`).
- **Autres tests, lint, types, Prettier** : propres.

## Points ouverts

- **Une seule photo** : la maquette n'en montre qu'une. Une galerie (plusieurs photos, ordre) viendrait plus tard si les propriétaires la demandent.
- **Horaires différents selon les jours** (par exemple un dimanche plus court) : pas prévus. Les trois choix couvrent les sites de la démo et la maquette.
- **Mobile** : la carte du code de l'application reprendra `accessShortText` (« 7j/7 · 6h – 22h », maquette « Mobile / C / 09 ») quand le mobile reprendra.

## Exemples

`docs/exemples/site-photo-horaires` : les règles, les vrais appels de l'API, et la photo avant et après son traitement.
