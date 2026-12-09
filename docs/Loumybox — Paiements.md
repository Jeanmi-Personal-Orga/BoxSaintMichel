# Loumybox — Paiements

## Principe et modes de paiement

L'argent ne passe jamais par Loumybox : chaque loyer va directement sur le compte bancaire de la société propriétaire. Loumybox suit les échéances, enregistre les paiements, émet les quittances et relance ; il ne détient aucun fonds, ce qui le tient à l'écart de la réglementation des services de paiement (encaisser pour le compte d'autrui demande un agrément).

| Mode | Qui confirme le paiement | Délai avant confirmation | Phase |
| --- | --- | --- | --- |
| Chèque | Le propriétaire, à la remise du chèque | Le jour même | 2 (bêta) |
| Espèces | Le propriétaire, à la remise | Le jour même | 2 (bêta) |
| Virement | Le propriétaire, à réception sur son compte | 1 à 3 jours ouvrés | 2 (bêta) |
| Prélèvement SEPA | Automatique, par le prestataire de paiement | Quelques jours ouvrés après le déclenchement | 3 |
| Carte bancaire (premier mois, dépôt en location directe) | Automatique, par le prestataire de paiement | Immédiat | 3 |

En phase 2 (bêta), tous les paiements sont donc saisis par le propriétaire, et le paiement en ligne est simulé : les écrans de paiement s'affichent, mais aucun argent n'est débité et aucune donnée bancaire n'est demandée. Le prélèvement et la carte réels arrivent avec la phase 3.

**Ce que montrent les maquettes**

- **Tunnel de réservation (parcours E)** : à l'étape 4, le candidat choisit son mode de paiement (chèque, espèces, virement ou prélèvement SEPA). En bêta, le prélèvement s'affiche mais aucun mandat ni RIB n'est demandé.
- **Premier paiement après une demande acceptée** : loyer du premier mois et dépôt de garantie ensemble. Dans les maquettes, un chèque de 130 € (65 € de loyer et 65 € de dépôt pour le box B18). Le code d'accès est envoyé quand le propriétaire confirme la réception du chèque.
- **Location directe (parcours C)** : le premier paiement se fait en ligne par carte ; pendant la bêta, cet écran est simulé et le paiement réel se fait hors plateforme.
- **Hypothèses des maquettes** : dépôt de garantie égal à un mois de loyer, loyer payable le 5 du mois.
- **Plusieurs box** : une échéance par box et par mois ; le paiement regroupé de plusieurs box d'une même société est prévu plus tard.

## Cycle d'une échéance

Chaque mois de location donne une échéance, qui suit toujours le même chemin, de sa création à la quittance.

1. **Création** : le 1er du mois, la tâche planifiée crée une échéance (statut PENDING) pour chaque bail actif, avec le montant du loyer et la date d'échéance du bail.
2. **Paiement** : le locataire paie selon sa préférence. Le propriétaire confirme le paiement dans l'app (ou le prestataire le confirme en phase 3).
3. **Payé en entier** : l'échéance passe en PAID ; la quittance est générée en PDF et envoyée au locataire.
4. **Payé en partie** : l'échéance passe en PARTIAL ; un reçu est envoyé pour la somme versée, le reste reste dû.
5. **Pas payé à la date** : le lendemain de l'échéance, elle passe en LATE et apparaît dans les retards du tableau de bord.
6. **Relances** : à 5, 15 et 30 jours de retard, un email de relance part automatiquement (textes dans la charte éditoriale). Le propriétaire peut aussi relancer à la main.
7. **Au-delà** : Loumybox s'arrête à la troisième relance. La suite (mise en demeure, résiliation) relève du propriétaire et du bail.

**Exemple** : bail du box A07 à 85 €, échéance le 5. L'échéance de janvier est créée le 1er janvier ; sans paiement, elle passe en retard le 6 janvier, et les relances partent les 10, 20 janvier et 4 février.

## Rapprochement des paiements

En phase 2, rapprocher un paiement reçu de la bonne échéance se fait à la main ; une référence unique par bail rend ce geste rapide et sans erreur.

- **Référence de virement** : chaque bail a une référence fixe, par exemple `LBX-A07`, affichée au locataire dans le portail, sur le bail et dans les relances. Le locataire l'indique en libellé de chaque virement.
- **Saisie** : dans « Suivi des paiements », le propriétaire touche l'échéance, indique le montant, la date et le mode, puis valide. Un paiement plus grand que le montant dû est refusé : on le répartit sur plusieurs échéances.
- **Chèques et espèces** : saisis le jour de la remise. Pour les espèces, la quittance sert de preuve au locataire ; le propriétaire garde une trace de chaque remise.
- **Erreur de saisie** : seul un propriétaire peut annuler une confirmation ; l'annulation est tracée et la quittance concernée est retirée.
- **Plus tard** : la lecture automatique du compte bancaire (via l'open banking) pourra rapprocher les virements seule. Hors V1.

## Quittances, reçus et dépôt de garantie

Pour un box loué seul, la quittance n'est pas imposée par la loi de 1989, qui ne s'applique pas ; Loumybox l'émet quand même pour chaque échéance soldée, parce que c'est la preuve de paiement que les locataires attendent.

| Document | Quand | Contenu |
| --- | --- | --- |
| Quittance | Échéance entièrement payée | Société (nom, SIRET, adresse), locataire, box et site, période, montant du loyer, date et mode de paiement, mention « pour acquit », numéro unique |
| Reçu | Paiement partiel | Mêmes informations, avec la somme versée et le reste dû ; jamais intitulé « quittance » |
| Reçu de dépôt de garantie | Encaissement du dépôt | Montant, date, box, rappel des conditions de restitution du bail |

**Dépôt de garantie** : c'est une échéance à part (DEPOSIT), créée à l'activation du bail. À la fin du bail, l'app propose la restitution : montant restitué, retenues éventuelles avec leur motif et leurs justificatifs, date de restitution. Le délai de restitution est celui du bail (un mois dans le modèle).

**Numérotation** : les quittances sont numérotées par société et par année (par exemple `ABCSCI-2027-0042`), sans trou.

## Paiement en ligne (phase 3) : Stripe ou GoCardless

Pour des loyers de box de 45 à 140 €, Stripe coûte trois fois moins cher que GoCardless en prélèvement, et couvre aussi la carte bancaire : c'est la recommandation, à confirmer au moment de la phase 3.

|  | Stripe | GoCardless (offre Standard) |
| --- | --- | --- |
| Prélèvement SEPA | 0,35 € par prélèvement | 1 % + 0,20 €, plafonné à 2 € (hors TVA) |
| Carte bancaire européenne | 1,5 % + 0,25 € | Non proposée |
| Contestation d'un prélèvement | 15 € | 7,50 € |
| Prélèvement de 85 € (box A07) | 0,35 € | 1,05 € |
| Un box à 85 € sur un an (12 prélèvements) | 4,20 € | 12,60 € |
| Premier mois et dépôt par carte (170 €) | 2,80 € | Prélèvement uniquement |

Tarifs publics relevés en décembre 2026, à revérifier avant de choisir : [tarifs Stripe](https://stripe.com/fr/pricing), [tarifs GoCardless](https://gocardless.com/fr-fr/tarifs). Montant Stripe de la contestation selon [Indy](https://www.indy.fr/guide/comptabilite-en-ligne/commerce/stripe-comptabilite/frais-stripe/).

**Comment l'argent arrive à chaque société** : Loumybox est une plateforme, chaque société doit donc avoir son propre compte chez le prestataire, relié à Loumybox.

- **Avec Stripe** : Stripe Connect. Chaque société crée un compte connecté depuis Loumybox (identité du gérant, IBAN de la SCI) ; les loyers arrivent sur ce compte puis sur l'IBAN de la société.
- **Avec GoCardless** : chaque société ouvre son compte GoCardless et autorise Loumybox à l'utiliser.
- **Mandat SEPA** : le locataire signe le mandat dans le formulaire du prestataire, au moment de la réservation ou depuis son portail. Le prestataire le conserve.
- **Webhook** : le prestataire prévient l'API de chaque prélèvement réussi, échoué ou contesté ; l'échéance se met à jour seule.

Frais à la charge de la société propriétaire, prélevés par le prestataire sur chaque encaissement.

## Sécurité et exports comptables

Loumybox ne voit jamais un numéro de carte et ne garde qu'un minimum de données bancaires, chiffrées.

- **Cartes** : saisies uniquement dans le formulaire du prestataire ; aucun numéro de carte ne passe par l'API ni la base.
- **IBAN** : celui de la société et ceux des locataires sont chiffrés en base et affichés masqués (`FR76 •••• •••• 684`) ; l'affichage en clair est réservé aux propriétaires et gestionnaires, et tracé.
- **Montants** : stockés en centimes, jamais en nombres à virgule, pour éviter les erreurs d'arrondi.
- **Webhooks** : signature vérifiée et traitement unique, pour qu'un même paiement ne soit jamais compté deux fois.

**Export comptable** : depuis « Suivi des paiements », un fichier CSV par période, une ligne par échéance.

| Colonne | Exemple |
| --- | --- |
| Société | ABCSCI |
| Site | Les Box du Moulin |
| Box | A07 |
| Locataire | Sophie Bernard |
| Type | Loyer ou dépôt de garantie |
| Période | 2027-01 |
| Montant dû | 85,00 |
| Montant payé | 85,00 |
| Date de paiement | 05/01/2027 |
| Mode | Prélèvement |
| Statut | Payé |
| N° de quittance | ABCSCI-2027-0042 |
