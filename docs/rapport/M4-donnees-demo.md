# M4 — Données d'exemple identiques aux maquettes

Branche `feat/m4-donnees-maquettes`. Ticket #13.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| `npm run db:seed` remplit une base de démonstration identique aux maquettes | Toutes les valeurs provisoires `[figma]` du seed sont remplacées par celles des maquettes web, lues dans le fichier Figma : adresses, modes de location, surfaces et loyers des 37 box, 29 baux en cours, locataires nommés avec leur ancienneté et leur mode de paiement, loyers de décembre, demandes, visites, associés, code d'accès d'A07. |

- **Lecture des maquettes** : sur les écrans de la page « 04 Web », on a relevé :
  - les plans des deux sites (surface de chaque box) ;
  - les pages publiques (grilles de loyers, box libres) ;
  - l'écran « Sociétés » (10 occupés sur 13, 19 sur 24, adresses, associés) ;
  - la liste des locataires et le suivi des paiements (noms, box, paiement, ancienneté, état du loyer) ;
  - le tableau de bord (visites de la semaine, demande de Lucas Moreau) ;
  - la fiche du box A07 (code 2580 #).
- **Ce que les maquettes ne détaillent pas** est complété de façon cohérente et marqué `[complété]` :
  - les noms des 22 autres locataires ;
  - le loyer des box de 4 et 12 m² à Saint-Michel ;
  - le second box « en attente » de Saint-Michel, B19 : une demande acceptée dont le bail est à signer.
- **Seed** (`apps/api/src/seed/`) :
  - données déclaratives dans `data.ts`, une ligne par bail ;
  - échéances créées en lot ;
  - visites placées à l'heure de Paris ;
  - code d'accès chiffré comme dans l'application.
- **Tests** : `seed.db.test.ts` vérifie les chiffres des maquettes, à la date des maquettes (10 décembre 2026), pour ne pas dépendre du jour.

## Vérifications

- **Tests** : 219 en base passent.
- **Base de démo** : re-semée. Les comptes `…@e2e.loumybox.fr` laissés par les parcours de bout en bout sont effacés.
- **Captures** : prises après le seed et comparées aux maquettes.
  - Tableau de bord de CFVSCI : 19 / 24 box occupés, 3 libres.
  - À traiter : la visite de Nicolas Perrin et la demande de Lucas Moreau.
  - Sept prochains jours : les visites de Nicolas Perrin, Inès Garnier et Paul Vidal.
  - Plan du Moulin : A05, A11 et A12 libres.

## Écarts avec les maquettes

Les maquettes ne sont pas toujours cohérentes entre elles : la démo suit les écrans de détail.

- **Propriétaire** : le tableau de bord montre « Julien Marchand », propriétaire des deux sociétés. La démo garde Claire Martin (ABCSCI) et Paul Garnier (CFVSCI), comme les autres écrans et le modèle de données.
- **Montants du tableau de bord** : la maquette affiche « 2 410 € sur 2 885 € attendus » et « En retard · 1 · 95 € », alors que ses lignes de détail donnent 55 € pour le loyer en retard de Thomas. La démo calcule les montants à partir des 29 baux.
- **Loyers attendus de Karim et Hugo** : leur échéance est le 15. Le 10 du mois, l'application les classe « À venir » ; la maquette les montre « En attente ». C'est la règle de l'application (statut selon l'échéance) qui s'applique.
- **Adresses e-mail** : les maquettes utilisent `@mail.fr`. La démo garde `@demo.loumybox.fr`, un domaine qui ne peut pas recevoir de vrais emails.
- **Associés de CFVSCI** : la maquette en montre deux. La démo en a trois, avec Claire Martin (exemple du modèle de données).

## Captures

| | |
| --- | --- |
| ![Tableau de bord CFVSCI](M4/5-tableau-de-bord-cfvsci.png) | ![Plan du Moulin](M4/3-plan-moulin.png) |
| Tableau de bord de CFVSCI | Plan des Box du Moulin |
| ![Paiements ABCSCI](M4/2-paiements-abcsci.png) | ![Page publique](M4/8-page-publique-saint-michel.png) |
| Paiements d'ABCSCI | Page publique de Box Saint-Michel |

Les autres captures sont dans `docs/rapport/M4` : tableau de bord et locataires d'ABCSCI, paiements et demandes de CFVSCI.

## Exemples

`docs/exemples/donnees-demo` : README (contenu de la démo, sources) et `box.json`, l'état réel des 37 box après le seed.
