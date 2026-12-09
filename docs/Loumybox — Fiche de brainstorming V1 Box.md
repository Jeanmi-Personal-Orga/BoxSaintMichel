# Loumybox — Fiche de brainstorming V1 Box

### Vision et positionnement

Loumybox est la plateforme qui fait gagner du temps aux propriétaires de box, et qui donne aux locataires une vue claire sur ce qu'ils louent et ce qu'ils paient. Le produit démarre sur le box, puis s'étend aux logements (appartements, maisons).

- **Promesse propriétaire :** louer, encaisser et ranger ses documents sans se déplacer ni courir après les loyers.
- **Promesse locataire :** réserver un box en ligne, puis retrouver au même endroit son bail, ses paiements, ses quittances et son code d'accès.
- **Différenciateur :** la gestion multi-sociétés. Un propriétaire pilote toutes ses SCI, chacune avec ses sites, ses biens et ses associés.
- **Pourquoi le box d'abord :** l'offre logicielle pour petits propriétaires de box est mince, alors que la gestion d'appartements est déjà très concurrencée et plus lourde réglementairement.

Aujourd'hui, le prototype existant (MyLocation / BoxSaintMichel) couvre sites, dossiers, locataires, baux, documents et partage. Il lui manque la couche Société, l'argent (paiements, quittances, relances) et toute la partie publique.

## Cibles et douleurs

La cible V1 est le propriétaire de box qui gère seul, à travers une ou plusieurs SCI, sans gestionnaire ni logiciel dédié.

| Profil | Ce qu'il fait aujourd'hui | Ce qui lui coûte du temps | Ce qu'il attend |
| --- | --- | --- | --- |
| Propriétaire (gérant de SCI) | Excel, dossiers papier, emails éparpillés | Visites, suivi des loyers payés en chèque ou virement, relances, quittances | Louer sans se déplacer, voir qui a payé, tout ranger par société |
| Associé d'une SCI | Demande des nouvelles au gérant | Aucune visibilité directe sur les revenus et l'occupation | Un accès en lecture à sa société |
| Locataire actuel | Appelle ou écrit au propriétaire | Retrouver son bail, une quittance, un code d'accès | Un espace avec paiements, documents et code |
| Futur locataire | Cherche sur Leboncoin, appelle, visite | Savoir si un box est libre, à quel prix, quelle taille | Voir les box libres, réserver ou louer en ligne |

Question ouverte : la cible prioritaire est-elle le particulier avec 10 à 20 box, ou le semi-pro avec plusieurs sites et plus de 100 box ?

## Modèle de données

La couche Société s'insère entre le propriétaire et ses sites : c'est elle qui porte les baux, les quittances, le compte bancaire et les associés. Elle doit être posée avant d'avoir des données réelles.

&#91;embedded content: modèle de données · propriétaire, sociétés, sites, biens\]

Sous chaque bien : un bail, un locataire, ses paiements et ses documents. Rôles prévus : propriétaire (tout), gestionnaire (opérations courantes), associé (lecture seule sur sa société), locataire (son portail uniquement).

## Périmètre V1 et hors V1

La V1 couvre le box de bout en bout : un propriétaire s'inscrit seul, ajoute ses sociétés et ses box, et loue en ligne, depuis une application mobile Expo testée en bêta fermée. Les logements arrivent ensuite.

| Dans la V1 | Plus tard |
| --- | --- |
| Application mobile Expo (iOS et Android), en bêta fermée | Publication sur l'App Store et Google Play |
| Sociétés → Sites → Box, avec import Excel des box | Appartements, maisons, locaux |
| Prise en main sans aide : parcours guidé en quelques étapes, modèles de bail de box | Charges et régularisations annuelles |
| Coffre-fort de documents par société, site, box et bail | Synchronisation Gmail / Outlook |
| Page publique du site : plan, box libres, tailles, prix (web) | Comptabilité et export expert-comptable |
| Demande de réservation ou location directe, au choix du propriétaire | Indexation automatique des loyers |
| Préférence de paiement du locataire : chèque, espèces, virement, prélèvement |  |
| Suivi des paiements, quittances automatiques, relances |  |
| Portail locataire : paiements, documents, code d'accès |  |
| Adresse email dédiée par société, emails rangés par box |  |
| Accès associés en lecture seule |  |

L'email intégré passe par une adresse dédiée par société (ex. `abcsci@loumybox.fr`) plutôt que par une synchronisation de la boîte du propriétaire : même bénéfice (rien ne se perd), pour une fraction de l'effort.

**Ajouts validés sur les maquettes (décembre 2026)** :

| Dans la V1 | Plus tard |
| --- | --- |
| Compte obligatoire pour réserver, louer ou demander une visite (email et mot de passe) | Paiement regroupé de plusieurs box d'une même société |
| Visites, activables site par site | Rappels par SMS |
| Documents demandés réglables par site, vérification des pièces par le propriétaire | Signature électronique réelle (phase 3) |
| « Mes box » et « Louer un autre box » pour un locataire qui en a plusieurs |  |
| Paiement et signature du bail : écrans présents, mais simulés pendant la bêta |  |

## Application mobile V1

La V1 est une application mobile Expo (React Native), distribuée à un petit groupe de propriétaires bêta-testeurs, sans passer par les stores.

| Sujet | Décision |
| --- | --- |
| Technologie | Expo et React Native, dans le monorepo (`apps/mobile`), appelant la même API Fastify que le web |
| Tests personnels | Expo Go, en scannant le QR code de `npx expo start` |
| Distribution aux bêta-testeurs | Distribution interne EAS Build : fichier APK sur Android, build ad hoc sur iPhone (compte Apple Developer, environ 99 € par an, appareils enregistrés) |
| Mises à jour pendant la bêta | EAS Update, sans réinstaller l'application |
| Interface | NativeWind avec les mêmes tokens que le web, composants au style shadcn adaptés au mobile |
| Page publique et réservation | Restent sur le web : un futur locataire venu d'une annonce n'installera pas d'application |

Expo Go ne sert pas pour les bêta-testeurs : depuis mai 2026, il n'ouvre plus les projets d'un autre compte Expo.

## Parcours de location

Pour chaque site, le propriétaire choisit le mode : demande de réservation à valider, ou location directe quand il a de la place et veut aller vite. Dans les deux cas, le locataire crée un compte et indique sa préférence de paiement.

&#91;embedded content: parcours de location · 2 modes, 1 validation\]

En location directe, le premier paiement se fait en ligne. Après une demande validée, il suit la préférence du locataire : chèque, espèces ou virement sont marqués « reçu » par le propriétaire, le prélèvement est suivi automatiquement.

| Préférence du locataire | Qui confirme le paiement | Quittance |
| --- | --- | --- |
| Prélèvement SEPA | Automatique | Envoyée automatiquement |
| Virement | Le propriétaire, en un clic | Envoyée après confirmation |
| Chèque | Le propriétaire, en un clic | Envoyée après confirmation |
| Espèces | Le propriétaire, en un clic | Envoyée après confirmation |

**Règles validées sur les maquettes**

1. **Compte obligatoire** : consulter la page publique se fait sans compte ; réserver, louer ou demander une visite demande un compte (email et mot de passe, 8 caractères minimum dont un chiffre, avec confirmation). Pas de lien de connexion par email. Tout compte, propriétaire ou locataire, accepte les conditions d'utilisation à sa création.
2. **Visites en option, site par site** : le propriétaire les active ou non, et règle les jours, les plages horaires, la durée (20 minutes), le délai minimum, la confirmation manuelle et les consignes au visiteur. Sans visites, la page publique n'affiche pas « Demander une visite ».
3. **Documents demandés par site** : pièce d'identité toujours exigée ; RIB, justificatif de domicile de moins de 3 mois, attestation d'assurance (au plus tard le jour de l'entrée) et Kbis (locataires professionnels) activables un par un. Pendant la bêta, le RIB reste désactivé : aucune donnée bancaire n'est collectée.
4. **Vérification des pièces** : une photo floue ou une pièce expirée est refusée au dépôt, avec un conseil pour recommencer. Le propriétaire valide chaque pièce ou en redemande une (motif : illisible, expirée, mauvais document, autre ; avec un message). Le candidat a 7 jours pour la renvoyer, sinon la demande est annulée. Une demande ne peut être acceptée qu'une fois ses pièces validées.
5. **Délais** : le candidat voit « réponse sous 48 h » ; sans décision, la demande expire au bout de 7 jours. Le box passe en attente dès la création de la demande, pour qu'il ne soit pas demandé deux fois.
6. **Conservation des pièces** : 3 mois après la fin du bail ; 30 jours pour une demande refusée ou annulée.
7. **Signature et premier paiement** : les écrans de signature (nom et code) et de paiement existent dès la V1, mais sont simulés pendant la bêta. Le bail réel est signé sur papier ou en PDF puis déposé dans l'app ; le premier paiement réel se fait hors plateforme (dans les maquettes, un chèque de 130 € : loyer et dépôt), et le code d'accès est envoyé à sa réception.

## Direction visuelle

Style épuré et classe : palette, typographie, composants et règles détaillés dans Doc.

## Parcours maquettés dans Figma

Les maquettes validées couvrent neuf parcours, reliés en prototype cliquable (pages 05 et 06 du Figma). L'application propriétaire et locataire est dessinée en format téléphone (390 × 844 px) ; le suivi des loyers, la page publique, le tunnel de réservation et l'espace locataire ont aussi une version web (1440 px), développée en phase 3.

| Parcours | Côté | Format | Ce qu'il montre |
| --- | --- | --- | --- |
| A — Je mets mes box en ligne | Propriétaire | Mobile | Inscription en 4 étapes, import des box, tableau de bord, plan du site |
| B — Je traite une demande | Propriétaire | Mobile | Liste des demandes, détail, acceptation, box en attente |
| C — Je loue un box (location directe) | Futur locataire | Mobile | Page publique, tunnel, premier paiement, code d'accès, portail |
| D — Je suis mes loyers | Propriétaire | Web | Suivi des paiements, retards, relance, paiement reçu |
| E — Je demande une réservation | Futur locataire | Mobile et web | Tunnel en 4 étapes (box, compte, documents, mode de paiement), attente, acceptation, signature du bail, premier paiement |
| F — Je demande une visite | Futur locataire | Mobile et web | Choix du créneau, visite à confirmer, visite confirmée |
| G — Je gère les visites | Propriétaire | Mobile et web | Visites à confirmer, autre créneau proposé, réglages des visites du site |
| H — J'envoie ma pièce d'identité | Futur locataire | Mobile | Photo, vérification, erreurs (photo floue, pièce expirée), encadré RGPD |
| I — Je vérifie les pièces d'un candidat | Propriétaire | Mobile et web | Validation, nouvelle pièce demandée, réglages des documents du site |

En plus des parcours : compte propriétaire, paiements, documents et compte du locataire ; sur le web, locataires, documents et emails, sociétés.

**Hypothèses retenues dans les maquettes** : location au mois sans durée minimale, préavis d'un mois, dépôt de garantie égal à un mois de loyer, loyer payable le 5 du mois.

## Hypothèses risquées et questions aux clients potentiels

L'hypothèse la plus risquée : un petit propriétaire de box paiera un abonnement pour un outil qui remplace son Excel. La maquette sert d'abord à tester ça.

| Hypothèse | Risque si elle est fausse | Question à poser pendant la démo |
| --- | --- | --- |
| Le propriétaire paiera un abonnement | Pas de modèle économique | « Combien de temps passez-vous par mois sur vos box ? Combien paieriez-vous pour le diviser par deux ? » |
| Le gérant a plusieurs sociétés ou associés | Le différenciateur multi-sociétés ne compte pas | « Combien de SCI gérez-vous ? Vos associés vous demandent-ils des comptes ? » |
| Le propriétaire acceptera la location directe sans visite | La location directe reste inutilisée | « Laisseriez-vous quelqu'un louer un box sans l'avoir rencontré ? À quelles conditions ? » |
| Les locataires utiliseront un portail | Le portail reste vide, le proprio continue à tout faire | « Que vous demandent vos locataires le plus souvent ? » |
| Le paiement par chèque ou espèces reste minoritaire | Le suivi automatique ne marche pas, saisie manuelle partout | « Comment vos locataires paient-ils aujourd'hui, en proportion ? » |
| Le propriétaire s'inscrit seul, sans aide | Coût d'accompagnement trop élevé | Lui faire faire l'écran 1 sans explication, et observer où il bloque |

Pour chaque démo, noter : nombre de box, nombre de sociétés, modes de paiement actuels, outil actuel, et les 3 écrans qui ont fait réagir.

**Hypothèse ajoutée : les visites** — le propriétaire acceptera de proposer des créneaux de visite dans l'app plutôt qu'au téléphone. Si elle est fausse, la fonction restera désactivée sur la plupart des sites. Question à poser pendant la démo : « Combien de visites faites-vous par mois, et comment les organisez-vous aujourd'hui ? »

## Idées parquées et prochaines étapes

La prochaine étape est de maquetter les 7 écrans clés dans Figma, puis de les montrer à 5 propriétaires de box.

**Idées parquées** (intéressantes, pas pour la V1) :

- Liste d'attente automatique : quand un box se libère, le premier candidat est prévenu.
- Génération automatique du code de portail ou de cadenas à la signature.
- Annonce Leboncoin générée depuis la page publique du site.
- Assurance box proposée au locataire pendant la réservation.
- Modèle économique à trancher : abonnement par box, par société, ou pourcentage sur les loyers encaissés.

**Prochaines étapes :**

- [ ] Maquetter les 7 écrans clés dans Figma, en format téléphone
- [ ] Préparer les données d'exemple (deux sociétés, sites, box, locataires dont un en retard)
- [ ] Ajouter la couche Société au modèle de données du prototype
- [ ] Créer l'application Expo dans `apps/mobile`, connectée à l'API existante
- [ ] Ouvrir un compte Apple Developer et configurer la distribution interne EAS
- [ ] Lister 5 propriétaires de box à rencontrer et recruter comme bêta-testeurs
- [ ] Préparer le script de démo avec les questions ci-dessus
- [ ] Trancher la cible prioritaire : particulier (10 à 20 box) ou semi-pro (plus de 100 box)
