# F1 — Site web aligné sur les nouvelles maquettes Figma

Branche `feat/figma-shell`, partie de P4 (`feat/p4-reminders`).

## Ce qui a changé

Les maquettes du prototype web (fichier Figma « Loumybox », page 06) ont changé le cadre de
l'espace propriétaire. Cette tâche reprend ce cadre et les variables de couleur. Le contenu des
pages sera repris écran par écran dans les tâches qui les concernent (W5 pour les paiements, etc.).

| Élément | Avant | Après (maquettes) |
| --- | --- | --- |
| Fond de page | gris clair `#F3F5F7` | beige chaud `#F6F3EE` (`surface/page`) |
| Cartes | arrondi 8 px | arrondi 16 px (`radius/card`, classe `rounded-card`) |
| Menu | collé au bord, sélecteur de société en haut, liste à plat | panneau blanc flottant arrondi à 20 px, « Loumybox / Espace propriétaire », groupes Gestion et Dossiers, compteurs, entrée active en sable doux `#F5EFE6` |
| Pied du menu | nom et email | carte utilisateur : initiales, nom, rôle, icône Paramètres ; l'email est dans le menu qui s'ouvre |
| En-tête | bouton du menu et « Loumybox » | sélecteur de société en pilule (« Société / ABCSCI ») et recherche |
| Libellés | Accueil, Documents | Tableau de bord, Documents et emails |
| Statuts | couleur pleine seulement | fonds teintés ajoutés (`bg-status-…-soft`) pour les pastilles des prochains écrans |

Compteurs du menu : nombre de box, demandes en attente, échéances en retard, nombre de locataires.
Ils réutilisent les requêtes déjà faites par les pages (même cache) ; un compteur à zéro est masqué.

La recherche de l'en-tête ouvre la liste des locataires filtrée (`/locataires?q=…`).

Tablette (moins de 1024 px) : le menu flottant se réduit aux icônes, comme avant. Téléphone : le
bouton de l'en-tête ouvre le menu.

## Captures

| Maquette | Avant | Après |
| --- | --- | --- |
| ![maquette](F1/maquette-site.png) | ![avant](F1/avant-site.png) | ![après](F1/apres-site.png) |

Autres captures : [locataires](F1/apres-locataires.png), [900 px, menu réduit aux icônes](F1/apres-900-icones.png),
[téléphone 390 px](F1/apres-390.png).

Documentation avec exemples : [`docs/exemples/maquettes-web/`](../exemples/maquettes-web/README.md)
(variables Figma → jetons CSS → classes, compteurs, recherche, exemple de carte).

## Vérifications

- Parcours dans Chromium à 1440, 1024, 900 et 390 px : connexion, tableau de bord, sites, plan
  d'un site, locataires, demandes, recherche « leroy » depuis l'en-tête → seul Thomas Leroy
  affiché. Aucune erreur JavaScript.
- `npm run typecheck`, `npm run lint`, `prettier --check .` : propres. Tests web : 18 réussis.

## Erreurs rencontrées et corrections

1. **Compteurs mal alignés.** Placés avec `SidebarMenuBadge` (position absolue), ils étaient
   plus hauts que le libellé ; un recentrage par `top-1/2` les a fait remonter encore. Corrigé
   en mettant le compteur dans la ligne du lien (flex), comme dans la maquette.
2. **Première série de captures « avant » vide.** Le code venait d'être remplacé et le serveur
   de développement recompilait pendant la connexion. Relancé après la recompilation.
3. **`tsc` lancé sans la configuration Next** : erreur sur `globals.css`, propre à la commande.
   La vérification passe par `npm run typecheck -w apps/web`.

## Points ouverts

- **Sociétés** (groupe Administration) : pas encore de page, l'entrée n'est pas ajoutée. Le
  changement de société se fait par le sélecteur de l'en-tête.
- **Compteur du tableau de bord** (« à traiter ») : il viendra avec le nouveau tableau de bord
  (calendrier, progression des loyers, liste « À traiter »).
- **Recherche** : locataires seulement ; la maquette annonce aussi les box.
- **Données de démonstration** : la base locale contient des modifications (« [figma] Adresse du
  site »). Elles ne viennent pas du code. `npm run db:seed` remet les données d'origine.
