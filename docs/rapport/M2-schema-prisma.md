# Rapport — M2 : schéma Prisma et première migration

- **Issue** : #11
- **Branche** : `feat/m2-prisma-schema`, construite sur `feat/m1-monorepo` (#52)
- **Statut** : terminé

## Critère de fin

> La migration passe sur une base vide.

Critère d'origine : « … et sur une copie de la base du prototype ». **Retiré le 9 décembre 2026** (voir plus bas).

| Cas | Résultat |
| --- | --- |
| Base vide | **Passe.** `docker compose down -v`, `up`, puis `npm run db:deploy` applique `20261209115038_init` et `20261209120903_partial_unique_indexes` ; `prisma migrate diff` ne trouve aucun écart entre la base et le schéma |

## Base du prototype : critère retiré

- Les données du prototype étaient **toutes fictives**.
- Le prototype est encore lisible dans les anciennes PR #1 et #2 (avant le reset). Son seed (`apps/api/prisma/seed.ts`) ne créait qu'un compte `admin@admin.fr` ; son schéma (`User`, `Site`, `Folder`, `Tenant`, `Lease`, `SiteUser`, `SiteInvitation`, `Email`) n'a pas de société ni de rôle par société.
- Faire passer la migration sur cette base aurait demandé une migration de l'ancien schéma vers le nouveau, pour ne conserver qu'un compte fictif. Le nouveau schéma repart donc d'une migration initiale propre.
- Conséquence : M3 (#12, reprise des données du prototype) est fermée comme sans objet ; environ une journée est libérée.

## Ce qui a été livré

- `apps/api/prisma/schema.prisma` : les 18 tables du document « Modèle de données » (schéma de départ et complément de décembre 2026, avec les champs ajoutés aux tables existantes).
- Migrations `20261209115038_init` (générée par Prisma) et `20261209120903_partial_unique_indexes` (écrite à la main, voir plus bas).
- Scripts : `db:migrate`, `db:deploy`, `test:db` à la racine et dans `apps/api`.
- Tests :
  - `shared-enums.test.ts` : les constantes de `packages/shared` (rôles, statuts des box) restent identiques aux enums Prisma ;
  - `schema.db.test.ts` (8 tests d'intégration sur une vraie base) : valeurs par défaut d'un box et d'un bail, unicité des adhésions, des références de box, des références de virement, des échéances par mois et des relances par niveau, un seul bail actif par box, un seul dépôt par bail, interdiction de supprimer un box qui a un bail. Les deux tests d'index partiels ont été vérifiés en échec sans les index.
- CI (job `compose`) : migrations sur base vide, contrôle d'écart schéma / base, tests unitaires et d'intégration dans Docker.

## Choix faits par rapport au document

Le schéma reprend le document tel quel, avec ces ajouts :

| Ajout | Raison |
| --- | --- |
| `binaryTargets` Debian et ARM64 | Images Docker (dev en x86, production sur le Raspberry Pi en ARM64) |
| Index sur les clés étrangères les plus lues (`Site.companyId`, `Lease.unitId + status`, `Payment.status + dueDate`, `Document.deleteAfter`, etc.) | PostgreSQL n'indexe pas les clés étrangères tout seul ; ces index servent le tableau de bord, les retards, les tâches planifiées et la purge des pièces |
| `Reminder` unique par (`paymentId`, `level`) | Règle P4 : chaque relance ne part qu'une fois ; la base le garantit même si la tâche tourne deux fois |
| `Document.reviewStatus` facultatif, sans valeur par défaut | Seules les pièces des candidats passent en revue ; un bail ou une quittance n'a pas de statut de revue |
| `Document.validUntil` en date seule (`@db.Date`) | Date d'expiration d'une pièce, sans heure |
| `Lease.signatureMode` à PAPER par défaut | « PAPER pendant la bêta » d'après le document |

## Index uniques partiels (décision du 9 décembre 2026)

Deux règles sont vérifiées par l'API **et** garanties par la base :

| Index | Règle |
| --- | --- |
| `Lease_unitId_active_key` : `Lease(unitId) WHERE status = 'ACTIVE'` | Un box n'a qu'un seul bail actif (règle 1) |
| `Payment_leaseId_deposit_key` : `Payment(leaseId) WHERE kind = 'DEPOSIT'` | Un seul dépôt de garantie par bail. L'unicité (`leaseId`, `kind`, `period`) ne le couvre pas : `period` est vide pour un dépôt, et PostgreSQL considère deux valeurs vides comme différentes |

Prisma 6 ne sait pas décrire ces index dans `schema.prisma` : ils sont écrits à la main dans la migration `20261209120903_partial_unique_indexes`. **Vérifié** : Prisma les ignore ensuite. `prisma migrate diff` ne signale aucun écart, et une migration générée après coup est vide (il ne cherche pas à les supprimer).

> Toute nouvelle règle de ce type suit le même chemin : migration créée avec `prisma migrate dev --create-only`, SQL écrit à la main, test d'intégration qui échoue sans l'index.

## Erreurs rencontrées et corrections

| # | Erreur | Cause | Correction |
| --- | --- | --- | --- |
| 1 | `docker compose exec api npx prisma migrate dev` (commande de la charte technique) ne trouve pas le schéma | La commande part de la racine du monorepo, le schéma est dans `apps/api/prisma` | Scripts `db:migrate`, `db:deploy`, `test:db` à la racine : `docker compose exec api npm run db:migrate` fonctionne ; README mis à jour. **La charte technique est à corriger** |
| 2 | `docker compose run --rm api npm test` : 2 tests échouent | Un conteneur lancé par `run` a un volume `node_modules` neuf, sans client Prisma généré | `pretest` et `pretest:db` lancent `prisma generate` |
| 3 | CI : `npm run test:db` introuvable à la racine | Script défini seulement dans `apps/api` | Script ajouté à la racine (erreur 1) |
| 4 | CI : `prisma validate` échoue, « Environment variable not found: DATABASE_URL » | Le schéma lit `env("DATABASE_URL")` même pour une simple validation ; la variable était définie sur la machine, pas dans le job `check` | Valeur fictive de `DATABASE_URL` dans le job `check` |
| 5 | Première version de ce rapport : « Prisma 6 supprimerait un index partiel à la migration suivante » | Hypothèse non vérifiée | Testé : faux, Prisma 6 ignore ces index. Les index partiels ont été ajoutés (voir plus haut) |

## Points du modèle à traiter dans les tâches suivantes

1. **Bail actif et dépôt (A5, P1)** : la base refuse les doublons (index partiels ci-dessus). L'API doit vérifier avant d'écrire, pour renvoyer un message clair, et traduire l'erreur d'unicité de Prisma (`P2002`) si deux requêtes arrivent en même temps.
2. **Auteurs des actions** (`decidedById`, `confirmedById`, `uploadedById`, `reviewedById`, `requestedById`) : simples identifiants, sans clé étrangère, comme dans le document. L'historique survit à la suppression d'un compte, mais la base ne vérifie pas que l'utilisateur existe.
3. **Statut du box** : stocké dans `Unit.status` mais « déduit des demandes et des baux » (règle 2). Il devra être recalculé par l'API à chaque changement de demande ou de bail (A4, A5).
