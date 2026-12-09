# Rapport — M4 : données d'exemple

- **Issue** : #13
- **Branche** : `feat/m4-seed`, construite sur `feat/m2-prisma-schema` (#53)
- **Statut** : mécanisme terminé ; données à aligner sur les maquettes Figma (lien du fichier manquant)

## Critère de fin

> `npm run db:seed` remplit une base de démonstration identique aux maquettes.

| Partie | Résultat |
| --- | --- |
| `npm run db:seed` remplit la base | **Fait.** `docker compose exec api npm run db:seed`, relançable : il vide la base puis la remplit, et donne toujours le même résultat |
| Identique aux maquettes | **Partiel.** Tout ce que citent les documents est repris ; le reste est provisoire, marqué `[figma]` dans `apps/api/src/seed/data.ts`, faute d'accès au fichier Figma |

## Contenu de la démo

| Élément | Valeur | Source |
| --- | --- | --- |
| Sociétés | ABCSCI, CFVSCI | documents |
| Sites | « Les Box du Moulin » (ABCSCI, 13 box A01 à A13), « Box Saint-Michel » (CFVSCI, B01 à B18) | documents ; nombre de box de Saint-Michel provisoire |
| Bail à jour | Sophie Bernard, box A07, 85 €, échéance le 5, référence `LBX-A07`, tous les loyers payés | documents |
| **Loyer en retard** | Thomas Leroy, box A03 : mois dernier en retard avec ses relances, mois en cours selon la date du jour | nom : documents ; box A03 provisoire |
| **Demande en attente** | Lucas Moreau sur le box B18 (65 €, dépôt 65 €), box en statut PENDING | documents |
| **Visite à confirmer** | Lucas Moreau, Box Saint-Michel, demain 10 h | provisoire |
| Rôles | Un même compte est propriétaire d'ABCSCI et associé de CFVSCI ; un second compte est propriétaire de CFVSCI | exemple du modèle de données ; noms provisoires |

Les dates sont calculées à partir du jour du seed : la démo montre toujours un retard, une demande et une visite à venir. Les statuts suivent les règles du document Paiements : retard le lendemain de l'échéance, relances à 5, 15 et 30 jours, datées du jour où elles seraient parties.

Statuts présents à l'écran : box FREE, PENDING, OCCUPIED ; échéances PAID et LATE ; demande PENDING ; visite TO_CONFIRM.

## Tests

- `data.test.ts` (4 tests) : données citées par les documents, calcul des mois, passage en retard le lendemain de l'échéance, relances du 10, 20 janvier et 4 février pour une échéance au 5 janvier (exemple du document Paiements).
- `seed.db.test.ts` (3 tests d'intégration) : seed relancé deux fois avec le même résultat, présence de tous les statuts demandés, refus en production.
- CI : le seed est lancé après les migrations sur une base vide.

## Erreurs rencontrées et corrections

| # | Erreur | Cause | Correction |
| --- | --- | --- | --- |
| 1 | Première version : toutes les relances datées du jour du seed | Seul le niveau de relance était calculé | `remindersDue` renvoie le niveau et la date d'envoi (échéance + 5, 15 ou 30 jours) |
| 2 | Risque : tests du schéma et du seed lancés en parallèle sur la même base, alors que le seed la vide | Vitest lance les fichiers de test en parallèle | `test:db` lance les fichiers l'un après l'autre (`--no-file-parallelism`) |

## Limites et suite

- **Maquettes Figma** : il faut le lien du fichier pour remplacer les valeurs `[figma]` (adresses, loyers et surfaces des autres box, nombre de box à Saint-Michel, box de Thomas Leroy, noms des propriétaires, autres locataires cités « etc. »).
- **Mots de passe** : les comptes de démo ne peuvent pas encore se connecter (`passwordHash` factice). Le hachage (Argon2 ou bcrypt, d'après la charte) est choisi en A1 (#14), qui donnera un mot de passe aux comptes de démo.
- **Codes d'accès et documents** : non remplis ; ils demandent le chiffrement et le stockage de fichiers (A6, #19).
- `npm run test:db` et `npm run db:seed` vident la base de développement : c'est voulu, le seed la recrée en une commande.
