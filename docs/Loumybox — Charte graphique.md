# Loumybox — Charte graphique

Loumybox adopte un style épuré et classe : beaucoup d'espace, une palette retenue, une typographie soignée qui remplace les effets. Chaque écran doit pouvoir se lire en trois secondes.

## Principes

1. **L'espace avant la décoration.** Marges généreuses, un seul message principal par écran.
2. **Deux couleurs au plus par écran**, en plus du texte et du fond.
3. **Une seule couleur d'action.** Le bleu pétrole signale ce qui se clique, rien d'autre.
4. **Des filets, pas des ombres.** Les cartes se distinguent par une bordure fine.
5. **La typographie hiérarchise.** Taille et graisse font le travail, pas la couleur.

## Palette

| Rôle | Couleur | Hex | Usage |
| --- | --- | --- | --- |
| Texte principal | Bleu nuit | `#0F1B2D` | Titres, texte courant, navigation |
| Texte secondaire | Gris ardoise | `#5B6676` | Légendes, libellés, dates |
| Action | Bleu pétrole | `#1F5F6B` | Boutons principaux, liens, sélection |
| Touche chaude | Beige sable | `#E8DCCB` | Bandeaux, fonds de sections, badges discrets |
| Fond de page | Gris très clair | `#F3F5F7` | Arrière-plan de l'application |
| Surface | Blanc | `#FFFFFF` | Cartes, tableaux, formulaires |
| Filets | Gris clair | `#E4E7EB` | Bordures de cartes, séparateurs |

**Statuts des box**, en teintes douces et désaturées (propositions à valider) :

| Statut | Couleur | Hex |
| --- | --- | --- |
| Libre | Vert sauge | `#7A9A82` |
| Occupé | Bleu nuit atténué | `#8A94A3` |
| En attente | Ambre doux | `#C9A45C` |
| Impayé | Terre cuite | `#B5654F` |

Un box n'a que trois statuts : libre, occupé, en attente. « Impayé » est le statut d'une échéance, pas d'un box ; sur le plan d'un site, il apparaît en surcouche sur un box occupé dont le loyer est en retard. Chaque couleur a sa version de fond teintée (tokens `status/…-soft` du Figma).

**Statuts des échéances, demandes et visites** : ils reprennent les mêmes quatre couleurs, sans en créer de nouvelles.

| Statut | Objet | Couleur |
| --- | --- | --- |
| Payé | Échéance | Vert sauge (`status/libre`) |
| À venir | Échéance | Bleu nuit atténué (`status/occupe`) |
| En retard, impayé | Échéance | Terre cuite (`status/impaye`) |
| En attente, à confirmer | Demande, visite | Ambre doux (`status/attente`) |
| Acceptée | Demande | Vert sauge (`status/libre`) |
| Confirmée | Visite | Vert sauge (`status/libre`) |
| Passée, annulée, expirée | Visite, demande | Bleu nuit atténué (`status/occupe`) |

### Thème sombre

Le site propose un thème sombre (maquettes « Web · Sombre »). Chacun le choisit dans « Paramètres », carte « Apparence » : clair, sombre, ou automatique (suit le réglage de l'appareil). Le choix vaut pour l'appareil. Le thème clair reste celui par défaut. Les mêmes rôles prennent d'autres valeurs :

| Rôle | Token Figma | Clair | Sombre |
| --- | --- | --- | --- |
| Fond de page | `surface/page` | `#F6F3EE` | `#0D1219` |
| Surface | `surface/card` | `#FFFFFF` | `#151C26` |
| Texte principal | `text/primary` | `#0F1B2D` | `#E8ECF1` |
| Texte secondaire | `text/secondary` | `#5B6676` | `#9BA6B4` |
| Action | `action/primary` | `#1F5F6B` | `#2F7F8C` |
| Filets | `border/default` | `#E4E7EB` | `#253040` |
| Touche chaude | `accent/sand` | `#E8DCCB` | `#4A4134` |
| Fond sable | `accent/sand-soft` | `#F5EFE6` | `#262019` |
| Impayé | `status/impaye` | `#B5654F` | `#C27561` |

Les autres statuts gardent leur couleur ; leurs fonds teintés sont foncés (`status/…-soft`). L'action est plus claire en sombre pour rester lisible. Les documents (PDF) et les emails restent en thème clair.

## Typographie

Titres en serif fine pour l'élégance, tout le reste en sans-serif sobre pour la lisibilité.

| Niveau | Police | Taille / interligne | Graisse |
| --- | --- | --- | --- |
| Titre de page | Serif (type Cormorant Garamond ou Fraunces) | 40 / 48 px | Regular |
| Titre de section | Serif | 28 / 36 px | Regular |
| Sous-titre | Inter | 20 / 28 px | Semibold |
| Texte courant | Inter | 15 / 24 px | Regular |
| Libellés, tableaux | Inter | 13 / 20 px | Medium |
| Petites mentions | Inter | 12 / 16 px | Regular |

Les montants (loyers, dépôts) s'affichent en chiffres tabulaires pour s'aligner dans les tableaux.

Les chiffres en serif (montants dans les titres, chiffres clés) utilisent aussi les chiffres alignés (option « Lining figures » de Cormorant Garamond), pour ne pas descendre sous la ligne.

## Espacements et formes

- Grille de 8 px : espacements de 8, 16, 24, 32, 48 et 64 px.
- Coins arrondis discrets : 6 px pour les boutons et champs, 8 px pour les cartes.
- Largeur de contenu maximale : 1200 px sur ordinateur.

## Tailles d'écran et responsive

Le site web et l'application sont 100 % responsive : chaque écran s'adapte à toutes les largeurs, du petit téléphone au grand écran d'ordinateur. Les formats de maquette (390 px sur mobile, 1440 px sur ordinateur) sont des références de dessin, pas des tailles figées.

| Appareil | Largeur | Point de rupture Tailwind | Mise en page |
| --- | --- | --- | --- |
| Petit téléphone (iPhone SE, Android d'entrée de gamme) | 360 à 375 px | par défaut | Une colonne. Taille minimale supportée : rien ne déborde ni n'est coupé |
| Téléphone standard | 390 à 393 px | par défaut | Une colonne. Format de maquette de référence |
| Grand téléphone (Pro Max, Plus) | 428 à 430 px | par défaut | Une colonne, plus d'air, aucun élément étiré |
| Grand téléphone en paysage, petite tablette | 640 px et plus | `sm` | Cartes de box en 2 colonnes |
| Tablette | 768 px et plus | `md` | Deux colonnes : liste à gauche, détail à droite. Barre d'onglets remplacée par une barre latérale réduite |
| Petit ordinateur, tablette en paysage | 1024 px et plus | `lg` | Barre latérale complète, tableaux à la place des cartes |
| Ordinateur | 1280 px et plus | `xl` | Contenu centré, largeur maximale 1200 px |

**Règles :**

- Aucune largeur fixe en dur : seules les marges latérales (16 à 20 px sur mobile, 32 px et plus sur ordinateur) et la largeur maximale de 1200 px sont fixées.
- Conçu d'abord pour le mobile, puis enrichi aux points de rupture plus larges (approche mobile first de Tailwind).
- Boutons principaux et champs en pleine largeur sur mobile, à largeur naturelle à partir de `md`.
- Images et plans de site redimensionnés à la largeur disponible, jamais de défilement horizontal de la page.
- Textes : tailles mobiles jusqu'à `md`, tailles ordinateur à partir de `lg`.
- Chaque écran clé est vérifié à 360, 390, 768 et 1440 px avant d'être validé, dans Figma comme dans le code.

Vérification faite sur les maquettes : tous les écrans mobiles s'affichent correctement à 360 px de large.

## Composants

| Composant | Style |
| --- | --- |
| Bouton principal | Fond bleu pétrole, texte blanc, hauteur 40 px, un seul par écran |
| Bouton secondaire | Contour bleu nuit 1 px, fond transparent |
| Lien | Bleu pétrole, souligné au survol |
| Carte | Fond blanc, filet `#E4E7EB`, padding 24 px, aucune ombre |
| Champ de formulaire | Hauteur 44 px, filet gris, contour bleu pétrole au focus, libellé au-dessus |
| Badge de statut | Pastille de couleur du statut + texte, fond teinté très léger |
| Tableau | Lignes séparées par des filets, pas de fond alterné, en-têtes en petites capitales grises |
| Plan d'un site | Grille de box aux coins arrondis, couleur du statut en fond léger, numéro au centre |

**Composants ajoutés avec les maquettes** :

| Composant | Style | Usage |
| --- | --- | --- |
| Interrupteur | Piste grise, bleu pétrole quand activé, 44 px de zone tactile | Activer les visites, un document demandé |
| Puce de créneau | Contour fin, fond bleu pétrole et texte blanc une fois choisie | Choix d'un créneau de visite |
| Case à cocher | Carré de 20 px, coins de 4 px, coche blanche sur bleu pétrole | Informations RGPD, conditions d'utilisation |
| Frise d'étapes | Points reliés ; étapes faites en bleu pétrole, à venir en gris | Suivi d'une demande (envoyée, acceptée, bail signé, code d'accès) |
| Fenêtre de dialogue | Carte blanche centrée, deux boutons, voile bleu nuit à 40 % | Confirmations avant une action définitive (web) |
| Panneau du bas | Coins supérieurs de 16 px, poignée, voile bleu nuit à 40 % | Choix et actions secondaires (mobile) |
| Notification | Bandeau en haut, icône succès ou information, disparaît seul | Confirmation d'une action |
| Indicateur d'étapes | Barre en 4 ou 5 segments | Tunnels d'inscription et de réservation |

## Implémentation avec shadcn/ui

La charte s'applique en surchargeant les variables du thème shadcn/ui (Tailwind CSS 4) : aucun composant n'est réécrit, seuls les tokens et quelques variantes changent.

```css
/* app/globals.css */
:root {
  --radius: 0.5rem;               /* cartes 8 px, boutons et champs 6 px (rounded-md) */
  --background: #F3F5F7;
  --foreground: #0F1B2D;
  --card: #FFFFFF;
  --card-foreground: #0F1B2D;
  --popover: #FFFFFF;
  --popover-foreground: #0F1B2D;
  --primary: #1F5F6B;
  --primary-foreground: #FFFFFF;
  --secondary: #E8DCCB;
  --secondary-foreground: #0F1B2D;
  --muted: #F3F5F7;
  --muted-foreground: #5B6676;
  --accent: #E8DCCB;
  --accent-foreground: #0F1B2D;
  --destructive: #B5654F;
  --border: #E4E7EB;
  --input: #E4E7EB;
  --ring: #1F5F6B;

  /* Statuts des box (tokens Loumybox) */
  --status-libre: #7A9A82;
  --status-occupe: #8A94A3;
  --status-attente: #C9A45C;
  --status-impaye: #B5654F;
}

@theme inline {
  --color-status-libre: var(--status-libre);
  --color-status-occupe: var(--status-occupe);
  --color-status-attente: var(--status-attente);
  --color-status-impaye: var(--status-impaye);
  --font-sans: var(--font-inter);
  --font-serif: var(--font-cormorant);
}
```

Polices chargées avec `next/font/google` (Inter et Cormorant Garamond), exposées en `--font-inter` et `--font-cormorant`. Les titres utilisent la classe `font-serif`.

| Besoin Loumybox | Composant shadcn/ui | Ajustement |
| --- | --- | --- |
| Bouton principal | `Button` variant `default` | Hauteur `h-10`, un seul par écran |
| Bouton secondaire | `Button` variant `outline` | Bordure `border-foreground` |
| Lien | `Button` variant `link` | Aucun |
| Carte | `Card` | Retirer `shadow-sm`, garder la bordure |
| Formulaires | `Form`, `Input`, `Label`, `Select` | Champs `h-11`, libellé au-dessus |
| Badge de statut | `Badge` | Ajouter 4 variantes : `libre`, `occupe`, `attente`, `impaye` (fond teinté à 10 %, pastille pleine) |
| Tableaux de locations et paiements | `Table` (ou `Data Table` pour tris et filtres) | Pas de fond alterné, en-têtes `text-muted-foreground uppercase text-xs` |
| Fiche box ou bail | `Sheet` (panneau latéral) | Ouverture depuis le plan ou un tableau |
| Confirmations | `AlertDialog` | Suppression, refus d'une demande |
| Sélecteur de société | `Select` ou `Command` | Dans l'en-tête, toujours visible |
| Navigation | `Sidebar` | Icônes lucide au trait fin |
| Dates (entrée, fin de bail) | `Calendar` + `Popover` | Format français |
| Notifications | `Sonner` | Discrètes, en haut au centre : jamais sur les boutons d’action, placés en bas à droite |
| Onglets d'une fiche | `Tabs` | Variante soulignée plutôt qu'en pastilles |

Pour Figma, la même base existe en kit shadcn/ui : il suffit d'y reporter ces tokens pour que maquettes et code restent alignés.

## Mobile (application Expo)

La V1 est une application mobile Expo en bêta fermée : tous les écrans sont conçus d'abord pour un téléphone. Les couleurs, statuts, polices et principes ci-dessus s'appliquent tels quels ; cette section adapte le reste.

**Format de maquette :** iPhone standard, 390 × 844 px dans Figma, en tenant compte des zones sûres (encoche en haut, barre de geste en bas).

| Niveau | Police | Taille / interligne | Graisse |
| --- | --- | --- | --- |
| Titre d'écran | Serif | 28 / 34 px | Regular |
| Titre de section | Serif | 22 / 28 px | Regular |
| Sous-titre | Inter | 17 / 24 px | Semibold |
| Texte courant | Inter | 16 / 24 px | Regular |
| Libellés | Inter | 14 / 20 px | Medium |
| Petites mentions | Inter | 12 / 16 px | Regular |

Le texte courant ne descend jamais sous 16 px sur mobile.

| Élément | Règle mobile |
| --- | --- |
| Navigation | Barre d'onglets en bas, 4 à 5 entrées avec icône et libellé. Propriétaire : Accueil, Sites, Paiements, Documents, Compte. Locataire : Mon box, Paiements, Documents, Compte |
| Sélecteur de société | En haut de l'écran d'accueil, ouvre une liste en panneau du bas |
| Marges | 16 à 20 px sur les côtés, 24 px entre les blocs |
| Zones tactiles | 44 × 44 px minimum pour tout ce qui se touche |
| Bouton principal | Pleine largeur, hauteur 48 px, fixé en bas de l'écran au-dessus de la barre de geste |
| Listes (box, locataires, paiements) | Cartes empilées remplacent les tableaux : une carte par élément, info principale à gauche, statut ou montant à droite |
| Fiche box ou bail | Écran complet avec retour en haut à gauche, onglets soulignés pour Bail, Paiements, Documents |
| Actions secondaires et choix | Panneau qui monte du bas (bottom sheet) plutôt que menus ou fenêtres |
| Plan d'un site | Grille de box zoomable et défilable, légende des statuts fixée en haut |
| Formulaires | Un champ par ligne, libellé au-dessus, clavier adapté (numérique pour montants, email, téléphone) ; tunnels découpés en étapes avec indicateur de progression |
| Documents | Liste avec icône de type, aperçu plein écran, ajout par appareil photo ou fichiers |
| Notifications | Bandeau discret en haut, disparaît seul |

**Implémentation :** shadcn/ui ne fonctionne pas en React Native. L'application utilise NativeWind (Tailwind pour React Native) avec les mêmes tokens que le web, et une bibliothèque de composants au style shadcn adaptée au mobile (par exemple react-native-reusables). Les polices passent par `expo-font`, les icônes par `lucide-react-native`.

## Iconographie et photos

- Icônes au trait fin (1,5 px), style lucide, jamais pleines.
- Photos des sites en grand format sur la page publique, lumière naturelle, sans filtre.
- Pas d'illustrations décoratives ni de personnages.

## À éviter

- Dégradés, ombres portées marquées, effets de verre.
- Couleurs vives, rouge ou vert saturés, y compris pour les statuts.
- Emojis, icônes pleines ou colorées.
- Plus d'un bouton principal par écran.
- Texte centré sur plusieurs lignes, sauf titres de la page publique.
