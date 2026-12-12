# W16 — Thème sombre et carte « Apparence »

Branche `feat/w16-theme-sombre`. Ticket #103. Maquettes « Web · Sombre / D / 01, D / 02, E / 07 » et « Web / Navigation / 04 – Paramètres ». Ferme le point « Apparence » laissé hors du ticket des paramètres du propriétaire.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Le site existe en thème clair et sombre, comme les maquettes « Web · Sombre » | Variables du thème sombre reprises des maquettes (`.dark` dans `globals.css`). Toutes les pages en profitent sans changement |
| La page Paramètres propose clair, sombre ou automatique, et le choix est gardé | Carte « Apparence » avec trois aperçus, comme la maquette. Le choix est gardé sur l'appareil. La carte est aussi dans « Compte » de l'espace locataire |

### Détails

- **Valeurs** : lues dans les variables Figma des écrans sombres (`surface/page`, `surface/card`, `text/primary`, `action/primary`…). Seul `status/occupe-soft` manquait. Il est déduit des autres fonds teintés.
- **Choix gardé** : dans le navigateur (`localStorage`), comme l'annonce la maquette (« le réglage s'applique sur cet appareil »). Il est suivi dans les autres onglets ouverts. En « automatique », le site change avec le réglage de l'appareil, sans recharger.
- **Sans flash** : un script dans le `<head>` pose le thème avant l'affichage.
- **Notifications** (sonner) : elles suivent le thème choisi.
- **Champs et barres de défilement** : `color-scheme` suit le thème, et le navigateur les dessine en sombre.
- **Code** : `lib/theme.ts` (choix, application, script) et `components/account/appearance-card.tsx`. Pas de nouvelle dépendance.

## Captures

| | |
| --- | --- |
| ![Tableau de bord](W16/1-tableau-de-bord.png) | ![Paramètres](W16/4-parametres.png) |
| Tableau de bord, à comparer à « Web · Sombre / D / 01 » | Paramètres et carte « Apparence » |
| ![Espace locataire](W16/5-espace-locataire.png) | ![Page publique](W16/6-page-publique.png) |
| Espace locataire | Page publique d'un site |
| ![Paiements](W16/2-paiements.png) | ![Site](W16/3-site.png) |
| Suivi des paiements | Fiche d'un site |

## Vérifications

- **Tests unitaires du web** : 65, dont 2 nouveaux (`lib/theme.test.ts`). Ils vérifient que « automatique » suit l'appareil, et que le script d'avant affichage applique le même choix, clair par défaut ou pour une valeur inconnue.
- **Parcours de bout en bout** : 5 sur 5. Le parcours « Paramètres » choisit « Sombre », vérifie la page après un rechargement, puis revient en clair.
- **Revue visuelle** : sept pages en thème sombre (captures ci-dessus et connexion). Aucun texte illisible, aucune couleur restée claire.
- **Autres tests, lint, types, Prettier** : propres.

## Points ouverts

- **Choix lié au compte** : il est gardé par appareil, comme sur la maquette. Le garder sur le compte demanderait une colonne et une route de plus.
- **Application mobile** : en pause. NativeWind est réglé sur la classe `dark` (B2) et pourra reprendre les mêmes valeurs.

## Exemples

`docs/exemples/theme-sombre` : le fonctionnement, et `variables.json`, les couleurs des deux thèmes extraites du code.
