# Loumybox — Sommaire et contrôle avant développement

Tous les documents nécessaires au développement existent et sont cohérents entre eux : la phase 2 peut démarrer le Jan 4, 2027, une fois les maquettes Figma validées et le contrat signé.

## Les documents

| Domaine | Document | Rôle | État |
| --- | --- | --- | --- |
| Produit | Doc | Vision, cibles, périmètre V1, parcours, écrans | Prêt |
| Design | Doc | Couleurs, typographie, composants, mobile, responsive | Prêt ; couleurs des statuts et police des titres à valider sur les maquettes |
| Design | Doc | Ton, vocabulaire, textes, emails | Prêt |
| Technique | Doc | Stack, Raspberry Pi, Dokploy, Docker, déploiement, sécurité | Prêt ; mode d'accès Internet à trancher |
| Technique | Doc | 18 tables (dont visites et documents demandés), rôles, statuts, schéma Prisma validé | Prêt |
| Technique | Doc | Routes, droits, webhooks, tâches planifiées | Prêt |
| Technique | Doc | Cycle des échéances, quittances, Stripe pour la phase 3 | Prêt |
| Organisation | Doc | 42 tâches : 50 jours au devis (janvier à juin 2027) et 16 jours ajoutés par les maquettes, à couvrir par un avenant ; onglet de rappel pour la phase 3 web | Prêt |
| Juridique | Doc | Mentions légales, CGU, confidentialité, bail de box | Prêt pour la bêta ; relecture juriste avant le lancement public |
| Juridique | Doc | Propriété du code, licence, sous-traitance RGPD | À valider et signer |
| Gestion | Doc | Devis DEV-2026-003 à 006 | Devis 1 signé ; devis 2 à envoyer |
| Gestion | Doc | FAC-2026-002 et 003 | Novembre émise ; décembre le 31/12 |

## Cohérence vérifiée

| Point vérifié | Résultat |
| --- | --- |
| Jours du backlog et du devis de la phase 2 | 50 jours dans les deux, bloc par bloc |
| Relances (modèle de données, API, charte éditoriale, paiements) | 5, 15 et 30 jours partout |
| Éditeur et hébergeur (documents légaux, contrat) | Valentin Rousseau EI partout |
| Paiements en bêta | Simulés, sans donnée bancaire : RIB retiré de la phase 2 dans l'API et le backlog |
| Référence de virement par bail | Ajoutée au modèle de données et au schéma Prisma (revalidé) |
| Prestataire de paiement | Stripe dans la charte technique et le document Paiements |
| Numéros de devis et factures | Suite continue avec ceux du projet Notys |

## Reste à faire avant le 4 janvier 2027

- [ ] Créer les maquettes Figma (7 écrans clés, prompt prêt) et les faire valider par SCI Loumie
- [ ] Valider les règles proposées : relances à 5, 15 et 30 jours, expiration des demandes à 7 jours, préavis du contrat
- [ ] Signer le contrat avec SCI Loumie, puis envoyer le devis DEV-2026-004 (phase 2)
- [ ] Choisir l'accès Internet du Raspberry Pi : ouverture de ports pour la bêta, puis Cloudflare Tunnel
- [ ] Réserver le domaine loumybox.fr et choisir le service d'emails
- [ ] Préparer le Raspberry Pi (SSD, Ubuntu Server, Dokploy) et le compte Apple Developer
- [ ] Mettre à jour `api.md` et `architecture.md` du dépôt à partir de ces documents
