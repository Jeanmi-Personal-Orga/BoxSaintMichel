# Rapport A5 — Baux : création, activation, fin

Issue #18 · Branche `feat/a5-leases`

## Critère de fin

> Un box n'a jamais deux baux actifs ; son statut suit le bail ; chaque bail a sa référence de virement unique.
>
> La base refuse un second bail actif sur un box et un second dépôt de garantie sur un bail (index uniques partiels `Lease_unitId_active_key` et `Payment_leaseId_deposit_key`, ajoutés en M2). L'API vérifie avant d'écrire et renvoie un message clair, y compris quand deux requêtes arrivent en même temps (erreur Prisma P2002).

**Atteint.** 19 tests d'intégration contre la vraie base vérifient chaque point :

- **Deux brouillons du même box activés en même temps** : un seul passe. L'autre reçoit 409 `UNIT_ALREADY_LEASED`, avec « Le box [référence] a déjà un bail en cours. Terminez-le avant d'en activer un autre. » Son échéance est annulée avec lui.
- **Le même bail activé deux fois en même temps** : un seul passe, l'autre reçoit 409 `LEASE_NOT_DRAFT`. Il y a un seul dépôt de garantie.
- **La base refuse elle-même**, sans passer par l'API, un second bail actif sur un box et un second dépôt sur un bail : erreur P2002.
- **Le chemin P2002 est vérifié aussi** : j'ai retiré temporairement la vérification préalable de l'API. Le test des activations simultanées est resté vert : c'est alors l'index de la base qui refuse, et l'API renvoie le même message clair, jamais une erreur 500. J'ai ensuite remis la vérification.
- **Le statut du box suit le bail** : en attente pour un brouillon, occupé à l'activation, libre à la fin.
- **Référence de virement unique** : LBX-A07, puis LBX-A07-2 pour le bail suivant sur le même box. L'unicité est garantie par la base, avec la règle de A4.

## Ce qui a été fait

| Route | Accès | Effet |
| --- | --- | --- |
| `GET /companies/:id/leases` | tous les rôles | Baux, filtrables par statut, site ou locataire |
| `POST /companies/:id/leases` | propriétaire, gestionnaire | Bail brouillon. Loyer et dépôt repris du box s'ils ne sont pas précisés. Le box passe en attente |
| `GET /companies/:id/leases/:leaseId` | tous les rôles | Détail : box, site, locataire, échéances |
| `PATCH /companies/:id/leases/:leaseId` | propriétaire, gestionnaire | Modifie un brouillon : dates, loyer, dépôt, jour de paiement (1 à 28) |
| `POST /companies/:id/leases/:leaseId/activate` | propriétaire, gestionnaire | Bail actif, signature papier datée. Crée l'échéance du dépôt (s'il y en a un) et celle du premier loyer. Box occupé. Inscrit au journal |
| `POST /companies/:id/leases/:leaseId/end` | propriétaire, gestionnaire | Date passée ou du jour : bail terminé, box libre. Date à venir : le bail reste actif jusque-là. Inscrit au journal |

- **Création protégée** : le box est verrouillé pendant la création. Deux créations simultanées sur le même box donnent un brouillon et un refus clair.
  - Un box qui a déjà un brouillon ou un bail actif est refusé.
  - Un box gardé par la demande en attente d'un autre candidat est refusé aussi, avec le message « Acceptez-la ou refusez-la d'abord ».
- **Premières échéances** : le dépôt et le loyer du premier mois sont dus à la date de début, comme le premier paiement du document Paiements (loyer et dépôt ensemble).
- **Tâche quotidienne « fin des baux »**, à 3 h comme le prévoit la spécification. Les baux arrivés à leur date de fin passent en ENDED et le box redevient libre. La tâche ne termine pas un bail avant sa date, et la relancer ne fait rien de plus.
- **Pièces du locataire** : à la fin du bail, celles des demandes du locataire pour ce box seront supprimées 3 mois plus tard (règle 11).
- **Statut du box recalculé** à partir de ses baux et demandes : occupé, en attente ou libre. C'est la règle du modèle de données, écrite à un seul endroit.
- **Paquet partagé** : schémas Zod des baux (dates au format AAAA-MM-JJ, fin après début, jour 1 à 28) et quatre codes d'erreur.

## Erreurs trouvées et corrigées

1. **Ordre des échéances.** Le dépôt et le loyer, dus le même jour, sortaient dans l'ordre de l'énumération Postgres (RENT, DEPOSIT) et non par ordre alphabétique : le test l'a montré. Le dépôt est maintenant toujours listé avant le loyer.
2. **Brouillons en double.** Les index de la base ne protègent que les baux **actifs**. Sans verrou, deux créations simultanées laissaient deux brouillons sur le même box. Le box est maintenant verrouillé le temps de la création, et un test le vérifie.

## Questions pour toi

- **Premier mois** : il est facturé en entier, même si le bail commence le 20. C'est ce que montrent les maquettes (65 € de loyer et 65 € de dépôt au premier paiement). Veux-tu plutôt un premier loyer au prorata des jours ?
- **Jour de paiement par défaut** : 1, la valeur du schéma de M2. Les maquettes supposent un loyer payable le 5 du mois. Faut-il passer la valeur par défaut à 5 ?

## Points d'attention

- **Échéances des mois suivants** : elles seront créées par la tâche du 1er du mois, avec la tâche des paiements (P1). Un bail terminé n'en recevra plus.
- **Messages de validation en anglais** : quand une valeur de liste est invalide (par exemple `status=FOO`), le détail renvoyé par Zod est en anglais. C'était déjà le cas avant A5. On peut passer tous les messages de Zod en français par une ligne de configuration, dans une tâche à part.
- Pas de suppression d'un bail brouillon : la spécification n'en prévoit pas. Le candidat peut annuler sa demande acceptée, et le brouillon part avec elle (A4).

## Vérifications

- Lint, format, types et `npm audit` (0 alerte) : OK.
- Tests d'intégration dans Docker : 115, dont 19 nouveaux. Tests unitaires : 40 (API), 16 (partagé), 13 (mobile).
- L'API Docker sert la liste des baux de démo (LBX-A03 sur le box A03, occupé, locataire Leroy) et refuse un filtre invalide.
