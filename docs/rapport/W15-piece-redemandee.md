# W15 — Une pièce redemandée prolonge la demande

Branche `feat/w15-piece-redemandee`. Ticket #102. Ferme deux points ouverts de W9 (pièces du candidat), repris par W10.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Tant qu'une pièce est redemandée, la demande n'expire pas avant le délai donné au candidat | L'échéance est gardée sur la demande (`Application.expiresAt`) et repoussée jusqu'au délai de la pièce redemandée |
| Les libellés des pièces utilisent l'apostrophe typographique | « Pièce d’identité », « Attestation d’assurance » |

### Échéance gardée sur la demande

- **Nouvelle colonne** `Application.expiresAt` (migration `20261212160000_application_expires_at`). Elle vaut 7 jours après l'envoi. La migration la calcule pour les demandes existantes et tient compte des pièces déjà redemandées.
- **Une seule règle partout** : la tâche de 3 h, l'acceptation, la redemande de pièce, le contrôle des baux concurrents et l'affichage lisent tous cette colonne. Avant, chacun recalculait « envoi + 7 jours ».
- **Pièce redemandée** : dans la même transaction que la redemande, l'échéance passe au délai du candidat s'il est plus tard. Elle n'est jamais avancée.
- **Affichage** : la liste des demandes, la fiche de la demande et le suivi du candidat montrent la nouvelle date sans changement côté web : ils lisaient déjà `expiresAt` dans la réponse de l'API.
- **Données de démonstration** : la demande de Lucas Moreau garde son échéance « envoi + 7 jours ».

### Apostrophes

`DOCUMENT_TYPE_LABELS` (paquet partagé) utilise l'apostrophe typographique. Le message de l'API « Il manque une pièce exigée : pièce d’identité » en profite. Les parcours de bout en bout acceptaient déjà les deux formes.

## Captures

![Demande prolongée](W15/1-demande-prolongee.png)

Demande de Lucas Moreau après la redemande de sa pièce d'identité : elle expire le 19 décembre au lieu du 17.

## Vérifications

- **Tests en base** : 234, dont 1 nouveau. Il couvre une pièce redemandée le 6e jour : échéance repoussée côté propriétaire et côté candidat, pas d'expiration le lendemain, échéance jamais avancée. Le test « demande expirée pas encore traitée » vieillit maintenant l'échéance plutôt que la date d'envoi.
- **Migration** : `prisma migrate diff` entre la base migrée et le schéma ne trouve aucun écart.
- **Scénario réel sur la démo** : voir `docs/exemples/piece-redemandee/appels.txt`.
- **Autres tests, parcours de bout en bout, lint, types, Prettier** : propres.

## Points ouverts

- **Délai de réponse annoncé** : la maquette annonce « sous 48 h ». L'application garde son délai réel de 7 jours (relevé dans W10).

## Exemples

`docs/exemples/piece-redemandee` : le scénario sur la démo, avec l'échéance avant et après la redemande, et l'email reçu par le candidat.
