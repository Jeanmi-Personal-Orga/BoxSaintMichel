# W6 — Tableau de bord sur le site web

Branche `feat/w6-tableau-de-bord`, partie de W5 (`feat/w5-paiements`, PR #85). Ticket #69.

## Ce qui a été fait

### Page d'accueil de la société (maquette `Web / D / 01`, cadres 70:6461 et 70:6468)

| Élément | Comportement |
| --- | --- |
| En-tête | « Bonjour **Claire** » en serif, puis une phrase : le jour, ce qu'il y a à traiter (« 3 choses à traiter, dont 1 loyer en retard. »), la prochaine visite de la semaine. Boutons Exporter (CSV comptable du mois) et Ajouter un box (vers Sites et box ; caché pour l'associé). |
| Indicateurs | À traiter (bleu pétrole : nombre et détail « 1 demande · 1 visite à confirmer · 1 loyer en retard »), Box occupés (sur le total, barre, taux sur N sites), Loyers du mois (encaissé, barre, attendu), Box libres (par site). |
| Où en sont les loyers | Payé, En attente, En retard, À venir : nombre, montant et barre proportionnelle à l'attendu. |
| À traiter | Retards (un par bail), visites à confirmer, demandes ; onglets Tout, Demandes, Loyers. |
| Calendrier | Mois précédent / suivant, vue Mois ou Semaine, aujourd'hui en bleu nuit, points par jour : échéance, visite, relance, fin de bail. |
| Les sept prochains jours | Retards à relancer, puis jour par jour : visites, échéances non soldées, fins de bail. |
| Menu | « Tableau de bord » porte le nombre de choses à traiter (pastille de la maquette). |
| Téléphone | Indicateurs sur deux colonnes, cartes empilées, statut et action sous le texte dans « À traiter ». |

**Chaque chiffre mène à la liste correspondante** (critère du ticket) : le détail des liens est dans [`docs/exemples/tableau-de-bord`](../exemples/tableau-de-bord/README.md#où-mène-chaque-chiffre). Pour cela, le suivi des paiements lit deux nouveaux paramètres d'adresse : `statut` (filtre) et `paiement` (panneau ouvert).

### API

`GET /companies/:companyId/dashboard` (propriétaire, gérant, associé) renvoie tout ce que la page affiche en une requête. Les calculs sont des fonctions pures (`apps/api/src/dashboard/build.ts`) : groupes de loyers, regroupement des retards par bail, ordre « à traiter », jours du calendrier. Les visites sont rangées au jour de Paris (une visite à 0 h 30 tombe le bon jour). Règles : spécification de l'API, section « Tableau de bord ».

## Captures

| Maquette | Site |
| --- | --- |
| ![maquette en-tête](W6/maquette-en-tete.png) ![maquette](W6/maquette-corps.png) | ![tableau de bord](W6/tableau-de-bord.png) |

Avant : ![avant](W6/avant.png)

Autres : [retard → panneau du paiement](W6/retard-vers-panneau.png), [téléphone](W6/telephone.png).

La démonstration n'a ni demande, ni visite, ni fin de bail proche : la capture ne montre que le retard de Thomas Leroy. Les autres lignes sont couvertes par les tests d'intégration.

Écarts voulus avec la maquette :

- **Pas d'onglets « Toutes les sociétés / ABCSCI / CFVSCI »** sur la carte des loyers : le site travaille société par société (sélecteur de l'en-tête). Même point ouvert qu'en W5.
- **Pas de bouton « Confirmer » sur une visite** : les écrans de visite arrivent avec V6 (#49). La ligne s'affiche, sans action.
- **« Échéance le 5 du mois »** retiré du pied de la carte des loyers : le jour d'échéance dépend de chaque bail.
- **L'indicateur bleu s'appelle « À traiter »** au lieu de « D'ici 7 jours » : il compte tout ce qui est dans la liste, dont des visites plus lointaines à confirmer.
- **Visites à confirmer rangées sous l'onglet « Demandes »** (la maquette n'a pas d'onglet Visites).
- **Une ligne par bail en retard**, pas une par échéance : avec deux loyers impayés, Thomas Leroy apparaissait deux fois.

## Documentation et exemples

- [`docs/exemples/tableau-de-bord/README.md`](../exemples/tableau-de-bord/README.md) : champs de la réponse, groupes de loyers, ordre « à traiter », liens.
- [`api/01-tableau-de-bord.json`](../exemples/tableau-de-bord/api/01-tableau-de-bord.json), [`02-calendrier-mois-suivant.json`](../exemples/tableau-de-bord/api/02-calendrier-mois-suivant.json), [`03-mois-invalide.json`](../exemples/tableau-de-bord/api/03-mois-invalide.json) : réponses réelles.
- Script en lecture seule : `python3 apps/api/scripts/dashboard-example.py docs/exemples/tableau-de-bord`.
- Spécification de l'API : ligne de la route et règle « Tableau de bord ».

## Vérifications

- Tests d'intégration : 174 réussis, dont 6 nouveaux pour le tableau de bord (box par statut et par site, loyers du mois sans dépôts ni autres mois, ordre « à traiter » et regroupement par bail, visites annulées et confirmées exclues, sept jours, calendrier d'un autre mois, mois invalide, autre société).
- Tests unitaires : API 79 (groupes de loyers, ordre, regroupement, jours de Paris), web 28 (phrase d'accueil, résumé, grille du calendrier), shared 16.
- Mutations : dépôts comptés dans les loyers, visites annulées gardées, retards non regroupés, box de toutes les sociétés comptées : chaque fois un test échoue. Le filtre de société retiré sur les box libres ne change rien (ils sont ensuite rangés sur les sites de la société) : mutation sans effet, pas de fuite.
- Parcours dans Chromium, 16 étapes sans erreur JavaScript : chargement, phrase, indicateurs, compteur du menu, ligne de retard, aujourd'hui marqué, mois suivant, vue semaine, onglet Loyers, Box occupés → Sites, ligne En retard → suivi filtré « En retard », retard → panneau ouvert, téléphone sans débordement.
- Lint, typecheck, prettier : propres.

## Erreurs rencontrées et corrections

1. **Mode de location inconnu dans le test** : `mode: 'APPLICATION'` au lieu de `REQUEST` ; Prisma refusait la création. Corrigé.
2. **Même locataire deux fois dans « À traiter »** (loyers de novembre et de décembre en retard). Les retards sont regroupés par bail ; un test unitaire et le test d'intégration le vérifient.
3. **Pas de point d'échéance le 5** dans le calendrier : seules les échéances non soldées étaient lues. Toutes sont marquées ; les sept prochains jours ne gardent que les non soldées.
4. **« 11 à Les Box du Moulin »** : la tournure ne marche pas avec tous les noms de site. Devenu « Les Box du Moulin : 11 ».
5. **Nom coupé sur téléphone** dans « À traiter » : statut et action passent sous le texte.
6. **Premier passage du parcours en échec** : connexion tentée pendant la première compilation de la page. Relancé une fois la page compilée.
7. **Exemple JSON faux après les mutations** : le conteneur de l'API recharge désormais le code tout seul et avait gardé une version modifiée. Redémarré, exemples régénérés. À retenir : redémarrer l'API après des tests de mutation.

## Points ouverts

- Vue « Toutes les sociétés » (onglets de la carte des loyers).
- Confirmation d'une visite depuis le tableau de bord : avec V6.
- « Ajouter un box » mène à Sites et box ; un ajout direct demandera de choisir le site.
