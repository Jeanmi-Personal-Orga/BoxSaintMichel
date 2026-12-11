# Maquettes web : des variables Figma au code

Fichier Figma « Loumybox », page « 06 Prototype web » (cadre `21:805` pour le tableau de bord).
Ce dossier montre comment les variables et les composants des maquettes sont repris dans
`apps/web`.

| Fichier | Contenu |
| --- | --- |
| [`variables-figma.json`](variables-figma.json) | Les variables du prototype web, telles que Figma les donne, avec le jeton CSS qui les reprend. |

## Variables → jetons CSS → classes

Les jetons sont dans `apps/web/src/app/globals.css`. Chaque jeton déclaré dans `@theme inline`
devient une classe Tailwind (`bg-…`, `text-…`, `rounded-…`).

| Variable Figma | Valeur | Jeton CSS | Classe |
| --- | --- | --- | --- |
| `surface/page` | `#F6F3EE` | `--background` | `bg-background` |
| `surface/card` | `#FFFFFF` | `--card` | `bg-card` |
| `border/default` | `#E4E7EB` | `--border` | `border` |
| `text/primary` | `#0F1B2D` | `--foreground` | `text-foreground` |
| `text/secondary` | `#5B6676` | `--muted-foreground` | `text-muted-foreground` |
| `accent/sand` | `#E8DCCB` | `--secondary` | `bg-secondary` (avatars) |
| `accent/sand-soft` | `#F5EFE6` | `--sand-soft`, `--sidebar-accent` | `bg-sand-soft`, entrée active du menu |
| `status/libre-soft` | `#EFF3F0` | `--status-libre-soft` | `bg-status-libre-soft` |
| `status/occupe-soft` | `#F1F2F4` | `--status-occupe-soft` | `bg-status-occupe-soft` |
| `status/attente-soft` | `#FAF6EF` | `--status-attente-soft` | `bg-status-attente-soft` |
| `status/impaye-soft` | `#F8EFED` | `--status-impaye-soft` | `bg-status-impaye-soft` |
| `radius/card` | `16` | `--radius-card` | `rounded-card` |

## Exemple : une carte avec une pastille « En retard »

```tsx
<div className="flex flex-col gap-3 rounded-card border bg-card p-6">
  <span className="font-serif text-[28px] leading-9">Box A03</span>
  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-status-impaye-soft px-2.5 py-0.5 text-[13px] font-medium">
    <span className="size-1.5 rounded-full bg-status-impaye" aria-hidden />
    En retard · 12 j
  </span>
</div>
```

## Composants repris

| Composant Figma | Code |
| --- | --- |
| Barre latérale propriétaire (`4:65`) | `components/app/app-shell.tsx` : `Sidebar variant="floating"`, groupes Gestion / Dossiers, compteurs, carte utilisateur. |
| En-tête propriétaire (`4:145`) | `CompanySwitcher` (sélecteur de société en pilule) et `HeaderSearch` dans le même fichier. |
| Carte | `components/ui/card.tsx` et tous les blocs `rounded-card border bg-card`. |

Les icônes des maquettes sont celles de Lucide (mêmes tracés) : `LayoutDashboard`, `Warehouse`,
`Inbox`, `Wallet`, `Users`, `Folder`, `Building2`, `Settings`, `Search`, `ChevronDown`.

## Compteurs du menu

| Entrée | Compteur | Source |
| --- | --- | --- |
| Sites et box | nombre de box | `GET /companies/:id/sites` → somme des `unitCounts.total` |
| Demandes | demandes en attente | `GET /companies/:id/applications` → statut `PENDING` |
| Paiements | échéances en retard | `GET /companies/:id/payments?status=LATE&limit=1` → `totals.count` |
| Locataires | nombre de locataires | `GET /companies/:id/tenants` |

Un compteur à zéro n'est pas affiché.

## Recherche de l'en-tête

`Entrée` dans le champ ouvre `/gestion/<société>/locataires?q=<texte>` : la liste des locataires
s'ouvre déjà filtrée, et le filtre reste modifiable dans la page. Exemple :
`/gestion/<société>/locataires?q=leroy`.
