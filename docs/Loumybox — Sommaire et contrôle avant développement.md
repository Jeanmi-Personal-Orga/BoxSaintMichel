# Loumybox — Sommaire et contrôle avant développement

État au 15 décembre 2026.

- **Documents** : tous ceux qui servent au développement sont dans `docs/` et cohérents entre eux.
- **Maquettes Figma** : faites et validées. Elles couvrent 9 parcours, en version téléphone et web.
- **Version web** : développée (tickets W1 à W13, E1 à E3, M4) ; finitions faites (W14 à W21). Site vitrine, recherche et photos en cours (W22 à W27, cadrage du 15 décembre 2026).
- **Application mobile** : reprend une fois la version web terminée.

## Les documents

| Domaine | Document | Rôle | État |
| --- | --- | --- | --- |
| Produit | [Vue d'ensemble](Vue%20d'ensemble.md) | Le projet en une page : pour qui, quoi, phases | Prêt |
| Produit | [Fiche de brainstorming V1 Box](Loumybox%20—%20Fiche%20de%20brainstorming%20V1%20Box.md) | Vision, cibles, périmètre V1, parcours, règles validées sur les maquettes | Prêt |
| Design | [Maquettes Figma](https://www.figma.com/design/TnYi8mLjGVmCwtTASWujIW/Loumybox) | 9 parcours en prototype cliquable, écrans téléphone et web | Validées ; le site les suit |
| Design | [Charte graphique](Loumybox%20—%20Charte%20graphique.md) | Couleurs, typographie, composants, mobile, responsive | Prêt |
| Design | [Charte éditoriale](Loumybox%20—%20Charte%20éditoriale.md) | Ton, vocabulaire, textes, emails | Prêt |
| Technique | [Charte technique](Loumybox%20—%20Charte%20technique.md) | Stack, Raspberry Pi, Dokploy, Docker, déploiement, sécurité | Prêt ; mode d'accès Internet à trancher (#4) |
| Technique | [Modèle de données](Loumybox%20—%20Modèle%20de%20données.md) | Tables (dont visites et documents demandés), rôles, statuts, schéma Prisma | Prêt ; appliqué dans `apps/api/prisma` |
| Technique | [Spécification de l'API](Loumybox%20—%20Spécification%20de%20l'API.md) | Routes, droits, webhooks, tâches planifiées | Prêt ; résumé du code dans [`api.md`](../api.md) |
| Technique | [Paiements](Loumybox%20—%20Paiements.md) | Cycle des échéances, quittances, Stripe pour la phase 3 | Prêt |
| Technique | [`architecture.md`](../architecture.md) | Le code tel qu'il est : dépôt, parcours d'une requête, sécurité, CI | Prêt |
| Organisation | [Backlog phase 2](Loumybox%20—%20Backlog%20phase%202.xlsx) | 42 tâches : 50 jours au devis, plus 16 jours ajoutés par les maquettes (avenant) ; onglet de rappel pour la phase 3 | Prêt ; suivi dans les tickets GitHub |
| Juridique | [Contrat avec SCI Loumie](Loumybox%20—%20Contrat%20avec%20SCI%20Loumie.pdf) | Propriété du code, licence, sous-traitance RGPD | À valider et signer |

**Documents hors du dépôt** : ces pièces n'ont pas leur place dans un dépôt de code et sont conservées à part.

- **Documents légaux** (mentions légales, CGU, confidentialité, bail de box) : prêts pour la bêta. Une relecture par un juriste est prévue avant le lancement public, et ils seront ajoutés au site avec le ticket V1 (#44).
- **Devis et factures** (DEV-2026-003 à 006, FAC-2026-002 et 003) : documents de gestion.

## Cohérence vérifiée

| Point vérifié | Résultat |
| --- | --- |
| Jours du backlog et du devis de la phase 2 | 50 jours dans les deux, bloc par bloc |
| Relances (modèle de données, API, charte éditoriale, paiements, code) | 5, 15 et 30 jours partout |
| Éditeur et hébergeur (documents légaux, contrat) | Valentin Rousseau EI partout |
| Paiements en bêta | Simulés, sans donnée bancaire : RIB retiré de la phase 2 dans l'API, le backlog et l'écran des pièces demandées |
| Référence de virement par bail | Dans le modèle de données, le schéma Prisma et l'API (`LBX-<box>`) |
| Prestataire de paiement | Stripe dans la charte technique et le document Paiements |
| Routes de l'API | 102 routes dans le code, toutes dans la spécification ; seules manquent celles de la phase 3. Écarts listés dans `api.md` |
| Données de démonstration | Identiques aux maquettes web (`npm run db:seed`, rapport M4) |

## Avancement

Chaque tâche terminée a son rapport dans [`docs/rapport`](rapport), avec des captures d'écran. Ses exemples réels (JSON, PDF, emails) sont dans [`docs/exemples`](exemples).

| Bloc | Tâches | État |
| --- | --- | --- |
| Socle | M1 monorepo, M2 schéma Prisma, M4 données de démo | Fait |
| API | A1 à A6 (comptes, sociétés, sites, locataires, baux, documents), P1 à P4 (échéances, paiements, quittances, relances) | Fait |
| Web | W1 à W13 (socle, sites et box, demandes, fiche box, paiements, tableau de bord, prise en main, page publique, espace candidat, réglages, portail locataire, emails rangés, tests de bout en bout) | Fait |
| Web, finitions | W14 bail en PDF et email du code d'accès ; W15 pièce redemandée qui prolonge la demande ; W16 thème sombre ; W17 attestation d'assurance déposée par le locataire ; W18 pièces jointes des emails ; W19 photo, horaires et équipements du site ; W20 changement d'adresse email ; W21 autre société, vue « Toutes les sociétés », favicon | Fait |
| Web, site vitrine (cadrage du 15 décembre 2026, maquettes « Parcours V ») | W22 deux domaines (`loumybox.fr`, `app.loumybox.fr`) ; W23 emplacement des sites ; W24 recherche par proximité ; W25 accueil et résultats ; W26 fiche publique et pages par ville ; W27 photos des sites et des box | W22 fait ; W23 à W27 à faire |
| Emails | E1 envoi (mise en page, DKIM), E2 et E3 emails sur les fiches | Fait |
| Mobile | B1, B2 faits ; B3, O1 à O7, L1 à L4, V1 à V8, D1 à D3 | En pause jusqu'à la fin du web |

## Reste à faire

- [x] Créer les maquettes Figma et les faire valider par SCI Loumie
- [x] Mettre à jour `api.md` et `architecture.md` du dépôt à partir de ces documents (#8)
- [x] Écrire `PATCH /me` et rendre modifiable la page « Mon compte » du propriétaire (écart relevé dans `api.md`)
- [ ] Valider les règles proposées : relances à 5, 15 et 30 jours, expiration des demandes à 7 jours, préavis du contrat (#7)
- [ ] Signer le contrat avec SCI Loumie, puis envoyer le devis DEV-2026-004 (phase 2)
- [ ] Choisir l'accès Internet du Raspberry Pi : ouverture de ports pour la bêta, puis Cloudflare Tunnel (#4)
- [ ] Réserver le domaine loumybox.fr et choisir le service d'emails (#5)
- [ ] Préparer le Raspberry Pi (SSD, Ubuntu Server, Dokploy) et le compte Apple Developer (#6)
