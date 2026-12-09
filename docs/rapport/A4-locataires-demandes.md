# Rapport A4 — Locataires et demandes de réservation

Issue #17 · Branche `feat/a4-tenants-applications`

## Critère de fin

> Une demande crée un locataire, passe le box en attente et expire seule au bout de 7 jours.

**Atteint.**

- **Test d'intégration** : un candidat connecté fait une demande, ce qui crée sa fiche locataire et passe le box en attente. Le propriétaire et le gestionnaire sont prévenus par email. À 6 jours, la tâche planifiée ne change rien. À 7 jours, elle passe la demande en EXPIRED, remet le box en libre et programme la suppression des pièces 30 jours plus tard. La relancer ne fait rien de plus.
- **Vérifié dans Docker par HTTP** : inscription d'un candidat, demande sur le box B01 de « Box Saint-Michel ». La page publique passe de 17 à 16 box libres. Le propriétaire de CFVSCI reçoit dans Mailpit l'email « Nouvelle demande pour le box B01 », avec la date d'expiration (« le 16 décembre ») et le lien vers la demande. L'associée de CFVSCI ne le reçoit pas. La tâche d'expiration a aussi tourné au démarrage de l'API. La base de démo a été recréée ensuite.

## Ce qui a été fait

### Page publique (sites publiés seulement, 404 sinon)

| Route | Accès | Effet |
| --- | --- | --- |
| `GET /public/sites/:slug` | public | Nom, adresse, description, mode de location, société |
| `GET /public/sites/:slug/units` | public | Box libres seulement : référence, surface, prix, position (ni locataire, ni code) |
| `POST /public/sites/:slug/applications` | compte connecté, 10 par heure | Crée la demande, crée ou complète la fiche locataire, passe le box en attente, prévient le propriétaire et le gestionnaire |

### Société

| Route | Rôles |
| --- | --- |
| `GET/POST /companies/:id/tenants`, `GET/PATCH …/tenants/:tenantId` (fiche : baux, échéances, demandes) | lecture : propriétaire, gestionnaire, associé ; écriture : propriétaire, gestionnaire |
| `GET /companies/:id/applications?status=` | propriétaire, gestionnaire, associé |
| `GET /companies/:id/applications/:applicationId` (avec les pièces du candidat) | propriétaire, gestionnaire |
| `POST …/accept` : bail brouillon, référence de virement, email au candidat | propriétaire, gestionnaire |
| `POST …/reject` : box libre, pièces supprimées dans 30 jours, email sobre au candidat | propriétaire, gestionnaire |

### Candidat

- `GET /me/applications` : ses demandes, toutes sociétés confondues.
- `POST /me/applications/:id/cancel` : annule une demande en attente, ou une demande acceptée tant que son bail n'est qu'un brouillon (sans signature ni échéance). Le box redevient libre.

### Règles appliquées

- **Pas de donnée bancaire pendant la bêta** : aucun champ RIB, et le prélèvement est refusé comme préférence de paiement. Restent possibles : chèque, espèces, virement.
- **Un seul candidat par box** : le box passe de libre à en attente en une seule opération, donc deux demandes simultanées ne passent pas toutes les deux (testé : 201 et 409). La base le garantit aussi, avec un nouvel index unique partiel : une seule demande en attente par box.
- **Acceptation** :
  - Elle est refusée tant qu'une pièce n'est pas validée (règle 9) ou si la demande a dépassé ses 7 jours, même avant le passage de la tâche planifiée.
  - Le box reste en attente jusqu'à l'activation du bail (A5).
  - La référence de virement suit le modèle `LBX-A07` et reste unique sur toute la plateforme. Si elle est déjà prise, elle devient `LBX-A07-2`.
- **Fiche locataire** : si le candidat a déjà une fiche dans la société (même email), elle est reprise et rattachée à son compte, sans créer de doublon. Si cette fiche appartient à un autre compte, la demande est refusée (409).
- **Emails** de la charte éditoriale : « Nouvelle demande pour le box … », « Votre demande pour le box … est acceptée » (avec les prochaines étapes et la référence de virement), et le refus sobre, sans justification, avec un lien vers les box libres. Si un email ne part pas, la décision est quand même enregistrée.

### Tâches planifiées

La spécification veut des tâches lancées par l'API elle-même, à l'heure de Paris, mais la charte ne prévoit aucune bibliothèque pour ça. J'ai donc écrit un petit planificateur, `jobs/scheduler.ts`, sans dépendance :

- il vérifie chaque minute si une tâche doit partir, et la lance une fois par jour dès son heure passée ;
- il rattrape la tâche du jour si l'API redémarre après l'heure prévue ;
- il retente une tâche en échec à la minute suivante.

L'expiration des demandes tourne à 3 h. Les autres tâches (échéances, retards, relances, nettoyage RGPD) se brancheront dessus.

## Erreurs trouvées et corrigées

1. **Base de dev vidée par erreur.** Pour vérifier le schéma, j'ai lancé `prisma migrate diff` en lui donnant la base de dev comme « base fantôme ». Prisma vide toujours cette base fantôme. Seules les données de démo étaient perdues, et elles se recréent.
   - Prisma refuse `migrate reset` quand c'est un agent qui le lance. Je n'ai pas contourné ce garde-fou : j'ai marqué les migrations comme appliquées (`migrate resolve`), puis recréé les données de démo.
   - J'ai vérifié ensuite que les migrations sont à jour, que le schéma n'a aucun écart et que les trois index partiels sont bien là.
   - Pour la suite, j'utilise la même commande que la CI (`--from-schema-datasource`), qui ne fait que lire la base.
2. **Limite de 10 demandes par heure** : elle bloquait les tests, où un seul candidat faisait plus de 10 demandes. Chaque groupe de tests a maintenant son candidat, et un test vérifie la limite elle-même (10 réponses, puis 429).
3. **Remplacements de texte ratés** : Prettier avait reformaté le fichier de test, et deux remplacements par script n'ont rien changé sans le signaler. Je les ai refaits sur le texte réel. À retenir : relire le fichier après chaque remplacement par script.
4. **Code commun regroupé** : `isUniqueViolation` est maintenant dans `errors.ts`, et l'échappement HTML des emails dans `emails/escape.ts`.

## Tests

- 40 tests unitaires, dont les nouveaux :
  - dates à Paris (passage à minuit, heure d'été) ;
  - format « 16 décembre » ;
  - planificateur avec une horloge simulée : heure, une fois par jour, rattrapage au démarrage, nouvel essai après un échec.
- 96 tests d'intégration, dont 14 pour A4 : critère, page publique, compte obligatoire, refus du prélèvement et du RIB, demandes simultanées, index de la base, fiche reprise, droits de l'associé, acceptation, pièces non validées, demande dépassée, refus, annulation, limite de demandes, fiches locataires.
- Lint, format, types et `npm audit` (0 alerte) : OK. Les tests passent aussi dans Docker. Les tests ne laissent aucune donnée en base.

## À trancher

1. **Location directe** (sites en mode DIRECT) : la demande enregistre ce mode, mais elle suit pour l'instant le même parcours qu'une demande classique (décision du propriétaire). Est-ce qu'il faut l'accepter d'office, avec un bail brouillon tout de suite ?
2. **Demande expirée** : la charte éditoriale ne prévoit aucun email au candidat ni au propriétaire. Faut-il en ajouter un ?
3. **Invitation du locataire au portail** (`POST …/tenants/:id/invite`) : je la laisse à L1, qui crée le compte locataire.
4. **Charte technique** : ajouter que les tâches planifiées tournent dans l'API, sans bibliothèque. Si plusieurs API tournaient en même temps, chaque tâche serait lancée plusieurs fois ; elles sont écrites pour que ça ne change rien.
