# Rapport P1 — Création automatique des échéances chaque mois

Issue #20 · Branche `feat/p1-monthly-payments`

## Critère de fin

> Le 1er du mois, chaque bail actif a son échéance, sans doublon si la tâche tourne deux fois.
>
> Le dépôt de garantie n'est créé qu'une fois par bail, garanti par l'index partiel `Payment_leaseId_deposit_key` (M2) ; les échéances RENT restent uniques par (bail, type, mois).

**Atteint.** 7 tests d'intégration contre la vraie base et 2 tests unitaires :

- **Chaque bail actif a son échéance** : statut « en attente », montant du loyer du bail, date d'échéance au jour de paiement du bail (le 5 pour un bail payable le 5).
- **Pas de doublon** :
  - La tâche relancée ne crée rien de plus.
  - Trois lancements simultanés donnent une seule échéance par bail. C'est l'index unique (bail, type, mois) de la base qui le garantit, pas seulement une vérification de l'API.
- **Dépôt de garantie** : la tâche n'en crée jamais. Il reste unique, créé à l'activation (A5), et la base refuse un second dépôt.
- **Tests vérifiés** : j'ai cassé le code exprès cinq fois. J'ai retiré la protection contre les doublons, pris le mois en heure UTC au lieu de Paris, facturé un bail fini le 1er, compté les brouillons et ignoré le jour de paiement. À chaque fois, au moins un test est passé au rouge. J'ai ensuite remis le code.

## Ce qui a été fait

- **Tâche « création des échéances »** (`apps/api/src/payments/monthly.ts`), à 6 h comme le prévoit la spécification.
- **Baux concernés** : actifs, commencés au plus tard dans le mois. Leur date de fin, le jour où le box redevient libre, doit tomber après le 1er.
  - Un bail qui finit le 1er février ne doit pas février.
  - Un bail qui finit le 15 février doit février en entier, comme le premier mois est dû en entier (A5).
- **Premier mois** : son loyer est déjà créé à l'activation, la tâche le saute.
- **Mois à l'heure de Paris** : le 1er avril à 1 h 30 à Paris, la tâche crée avril, même s'il est encore le 31 mars en UTC.

## Erreurs trouvées et corrigées

1. **1er du mois manqué.** La spécification dit « le 1er du mois, 6 h ». Lancée seulement ce jour-là, la tâche ne créait pas les loyers du mois si l'API était arrêtée le 1er, par exemple après une coupure de courant du Raspberry Pi. Personne ne s'en serait aperçu avant le mois suivant. La tâche tourne donc chaque jour à 6 h : le 1er elle crée les échéances, les autres jours elle ne trouve rien à faire, ou rattrape ce qui manque.
2. **Bail qui finit le 1er.** Ma première version facturait le mois d'un bail dont la date de fin tombe le 1er. Or ce jour-là le box est déjà libre. Seuls les baux qui finissent après le 1er doivent le mois, et un test le vérifie.
3. **Rapport A5** : il annonçait cette tâche avec A6 ; elle fait partie de P1. Corrigé dans la PR A6 (#62).

## Points d'attention

- **Bail actif depuis longtemps, saisi aujourd'hui** : par exemple un bail commencé en mars, activé en décembre. Il reçoit le loyer de mars à l'activation (A5) et celui de décembre par la tâche, mais rien entre les deux. C'est voulu : avec la prise en main (O1), le propriétaire saisira des locataires déjà en place, dont les mois passés sont payés. Créer ces mois ferait partir des relances pour des loyers déjà réglés.
- **Passage en retard et relances** : ils viennent avec P2 (7 h) et P4 (9 h).
- **Données de démo** : la tâche lancée sur la base de développement ne crée rien en décembre, puisque les loyers de décembre existent déjà (M4). En janvier, elle ajoutera ceux de janvier.

## Vérifications

- Lint, format et types : OK.
- Tests d'intégration dans Docker : 122, dont 7 nouveaux. Tests unitaires : 42 (API, dont 2 nouveaux), 16 (partagé), 13 (mobile).
- Lancée deux fois sur la base de développement : `{ period: '2026-12', created: 0 }` à chaque fois.
