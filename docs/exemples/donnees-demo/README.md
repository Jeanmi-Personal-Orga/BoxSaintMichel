# Données de démonstration

`npm run db:seed` (dans le conteneur : `docker compose exec api npm run db:seed`) efface la base de développement, puis la remplit avec la démo des maquettes Figma (page « 04 Web », écrans du jeudi 10 décembre 2026). Les dates sont recalculées à partir du jour où l'on lance la commande. La démo montre ainsi toujours un loyer en retard, une demande en attente et des visites dans la semaine.

[`box.json`](box.json) est l'état réel des 37 box après un seed, le 11 décembre 2026 : surface, loyer, statut, locataire, mode de paiement, date d'entrée et loyer du mois.

## Ce que contient la démo

| | Les Box du Moulin (ABCSCI) | Box Saint-Michel (CFVSCI) |
| --- | --- | --- |
| Adresse | 12 rue du Moulin | 3 avenue Saint-Michel |
| Location | directe | sur demande |
| Box | 13 (A01 à A13), de 4 à 12 m², de 55 à 120 € | 24 (B01 à B24), de 3 à 15 m², de 45 à 140 € |
| Occupés | 10 | 19 |
| Libres | A05, A11, A12 | B09, B21, B24 |
| En attente | — | B18 (demande de Lucas Moreau), B19 (bail à signer) |

- **Locataires des maquettes** : Sophie Bernard (A07, prélèvement, depuis mars 2025, code 2580#), Thomas Leroy (A03, virement, loyer de décembre en retard et relancé), Nadia Roussel (A01), Léa Fontaine (A09), Emma Petit (B04), Hugo Lambert (B07) et Karim Haddad (B12). Pour Hugo et Karim, le paiement de décembre est attendu, avec une échéance le 15.
- **Autres box occupés** : les maquettes les montrent occupés sans nommer le locataire. Ils ont des locataires fictifs, marqués `[complété]` dans `apps/api/src/seed/data.ts`.
- **Demandes** :
  - Lucas Moreau demande B18 (chèque, entrée le 1er du mois prochain) ;
  - Yanis Benali a été accepté sur B19, son bail est à signer.
- **Visites** :
  - Nicolas Perrin, B21, dans 2 jours à 10 h, à confirmer ;
  - Inès Garnier, B09, dans 4 jours à 14 h, confirmée ;
  - Paul Vidal, dans 6 jours à 10 h 30, confirmée.
- **Associés de CFVSCI** : Anne Marchand et Marc Lefèvre, en lecture seule. Claire Martin, propriétaire d'ABCSCI, en est aussi associée (exemple du modèle de données).
- **Emails rangés d'ABCSCI** : Thomas (A03), Sophie (A07), et un avis d'assureur à ranger.

Comptes et mots de passe : voir le README du dépôt, section « Comptes de démonstration ».

## Source des valeurs

Chaque valeur de `data.ts` porte sa source :

- **`[doc]`** : un document du projet ;
- **`[figma]`** : une maquette ;
- **`[complété]`** : une valeur fictive, cohérente avec un écran qui montre le chiffre sans le détail.

Le test `seed.db.test.ts` vérifie les chiffres des maquettes, à leur date :

- 10 box occupés sur 13 et 19 sur 24 ;
- 29 locataires ;
- les deux adresses ;
- A03 à 4 m² et 55 € ;
- les loyers de décembre (Thomas en retard ; Karim et Hugo attendus).
