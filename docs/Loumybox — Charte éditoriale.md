# Loumybox — Charte éditoriale

## Ton et principes d'écriture

Loumybox parle comme un gestionnaire de confiance : poli, clair et bref. L'utilisateur est vouvoyé partout, propriétaire comme locataire, parce que l'app manie de l'argent et des contrats.

1. **Vouvoyer, toujours**, dans l'app, les emails et les notifications.
2. **Dire l'essentiel en premier.** « Loyer de décembre reçu » plutôt que « Nous avons le plaisir de vous informer que… ».
3. **Des phrases courtes**, une idée par phrase, moins de 20 mots.
4. **Les mots de l'utilisateur, pas ceux du code** : « box » et non « unité », « demande » et non « application ».
5. **Rassurer sans infantiliser** : pas de points d'exclamation en série, pas d'emoji, pas de familiarité.
6. **Rester neutre sur les impayés** : on constate un retard, on ne reproche rien. Le ton se raffermit d'une relance à l'autre, jamais il ne menace.
7. **Toujours dire quoi faire ensuite** après une erreur ou un écran vide.

## Vocabulaire

Un même objet porte toujours le même nom, à l'écran, dans les emails et dans le support.

| Employer | À éviter | Précision |
| --- | --- | --- |
| box (invariable : un box, des box) | garage, local, dossier, unité, lot | « bien » seulement quand on parlera aussi des logements |
| site | résidence, propriété, bâtiment | Le lieu qui regroupe les box |
| société | SCI, entreprise, compte | « SCI » seulement dans le nom propre, comme « SCI Loumie » |
| propriétaire | bailleur, gestionnaire, admin | « bailleur » seulement dans le bail et les quittances |
| gestionnaire | manager, collaborateur | Rôle de quelqu'un qui gère sans être propriétaire |
| associé | partenaire, lecteur, viewer |  |
| locataire | client, preneur, utilisateur | « preneur » seulement dans le bail |
| demande de réservation | candidature, application, requête |  |
| location directe | réservation instantanée, achat |  |
| bail | contrat de location, contrat |  |
| loyer | mensualité, abonnement, facture |  |
| échéance | paiement dû, facture | Le loyer d'un mois donné |
| dépôt de garantie | caution | La caution est une personne qui se porte garante, pas une somme |
| quittance | reçu, facture | « reçu » pour un paiement partiel uniquement |
| relance | rappel, mise en demeure | « mise en demeure » est un acte juridique, jamais envoyé par l'app |
| en retard | impayé, en défaut | « impayé » accepté dans les vues propriétaire, jamais face au locataire |
| code d'accès | mot de passe du box, digicode |  |
| libre, occupé, en attente | disponible, loué, réservé | Les trois statuts d'un box, toujours ces mots |

## Textes de l'interface

**Boutons** : un verbe à l'infinitif suivi de ce qu'il fait, deux à quatre mots. Jamais « OK », « Valider » ou « Soumettre » seuls.

| Plutôt | Que |
| --- | --- |
| Ajouter un box | Nouveau |
| Accepter la demande | Valider |
| Marquer comme reçu | OK |
| Envoyer la relance | Envoyer |
| Louer ce box | Réserver maintenant ! |

**Messages d'erreur** : ce qui s'est passé, puis ce qu'il faut faire. Jamais de code technique, jamais « erreur inconnue » seul.

| Situation | Message |
| --- | --- |
| Champ obligatoire vide | Indiquez la surface du box. |
| Email invalide | Cette adresse email semble incomplète. Vérifiez-la. |
| Box déjà loué | Ce box vient d'être loué. Choisissez-en un autre parmi les box libres. |
| Droits insuffisants | Seul un propriétaire de la société peut faire cette modification. |
| Connexion perdue | Pas de connexion Internet. Vos modifications seront envoyées dès son retour. |
| Erreur du serveur | Un problème est survenu de notre côté. Réessayez dans quelques instants. |
| Import Excel en partie refusé | 38 box importés, 2 lignes ignorées : la colonne « Prix » est vide. |

| Dépôt d'une pièce | Message |
| --- | --- |
| Photo floue | La photo est floue. Posez la pièce à plat, dans un endroit bien éclairé, et reprenez-la sans bouger. |
| Pièce expirée | Cette pièce a expiré le \[date\]. Envoyez une pièce d'identité en cours de validité. |
| Fichier trop lourd | Ce fichier dépasse 10 Mo. Envoyez une photo ou un PDF plus léger. |
| Mot de passe trop court | Choisissez un mot de passe d'au moins 8 caractères, dont un chiffre. |
| Mots de passe différents | Les deux mots de passe ne correspondent pas. |

**Encadré au dépôt des pièces** : « Vos documents servent uniquement à étudier votre demande. Seul le propriétaire de \[société\] les voit. Ils sont supprimés 30 jours après un refus, ou 3 mois après la fin de votre bail. Vous pouvez y accéder, les corriger ou les faire supprimer. » Lien : « Politique de confidentialité ». Case à cocher : « J'ai lu comment mes documents sont utilisés. » (et non « J'accepte » : la transmission ne repose pas sur un consentement).

**Écrans vides** : dire pourquoi c'est vide et proposer l'action suivante.

| Écran | Texte | Bouton |
| --- | --- | --- |
| Aucun site | Ajoutez votre premier site pour y ranger vos box. | Ajouter un site |
| Aucun box | Ce site n'a pas encore de box. Ajoutez-les un par un ou importez un fichier Excel. | Importer des box |
| Aucune demande | Aucune demande en attente. Les nouvelles demandes apparaîtront ici. | — |
| Aucun retard | Tous les loyers du mois sont à jour. | — |
| Portail locataire sans bail | Votre bail apparaîtra ici dès que le propriétaire l'aura créé. | — |

**Confirmations** : courtes, au passé, avec l'objet concerné. Exemples : « Paiement de 85 € enregistré. », « Relance envoyée à Thomas Leroy. », « Box A07 ajouté. »

**Avant une action définitive** : dire ce qui sera perdu. « Supprimer le site Les Box du Moulin ? Ses 13 box et leurs documents seront supprimés. », avec les boutons « Supprimer le site » et « Annuler ».

## Emails et notifications

Chaque email part au nom de la société (« SCI Loumie via Loumybox »), avec un objet qui dit tout seul de quoi il s'agit. Les éléments entre crochets sont remplis automatiquement.

| Email | Objet | Corps (résumé) |
| --- | --- | --- |
| Invitation d'un membre | \[Société\] vous invite sur Loumybox | Qui invite, avec quel rôle, bouton « Accepter l'invitation », validité 7 jours |
| Demande reçue (propriétaire) | Nouvelle demande pour le box \[référence\] | Nom du candidat, box, bouton « Voir la demande », rappel : sans réponse, elle expire le \[date\] |
| Demande acceptée (candidat) | Votre demande pour le box \[référence\] est acceptée | Prochaines étapes : bail, premier paiement, dépôt de garantie |
| Demande refusée (candidat) | Votre demande pour le box \[référence\] | Refus sobre, sans justification, lien vers les autres box libres du site |
| Quittance | Quittance de loyer – \[mois\] – box \[référence\] | Montant, période, quittance en pièce jointe |
| Relance niveau 1 (5 jours) | Loyer de \[mois\] : paiement en attente | « Sauf erreur de notre part, le loyer de \[mois\] (\[montant\]) n'a pas encore été reçu. » Moyens de paiement. « Si vous avez déjà payé, ne tenez pas compte de ce message. » |
| Relance niveau 2 (15 jours) | Loyer de \[mois\] toujours en attente | Rappel du montant et de la date d'échéance, invitation à contacter le propriétaire en cas de difficulté |
| Relance niveau 3 (30 jours) | Loyer de \[mois\] : merci de régulariser | Montant dû, demande de régularisation sous 8 jours, coordonnées du propriétaire ; aucune menace ni mention de poursuites |

**Emails ajoutés avec les maquettes**

| Email | Destinataire | Objet | Corps (résumé) |
| --- | --- | --- | --- |
| Visite demandée | Propriétaire | Demande de visite le \[date\] à \[heure\] | Visiteur, créneau, box d'intérêt, boutons « Confirmer » et « Proposer un autre créneau » |
| Visite à confirmer | Visiteur | Votre demande de visite est envoyée | Créneau demandé, « le propriétaire vous confirmera la visite » |
| Visite confirmée | Visiteur | Visite confirmée le \[date\] à \[heure\] | Adresse, consignes du propriétaire, bouton « Annuler la visite » |
| Nouveau créneau proposé | Visiteur | Un autre créneau vous est proposé | Créneau proposé, message du propriétaire, boutons « Accepter » et « Choisir un autre créneau » |
| Visite annulée | Visiteur ou propriétaire | Visite du \[date\] annulée | Qui a annulé, message, lien pour reprendre un créneau |
| Rappel de visite | Visiteur | Rappel : visite demain à \[heure\] | Adresse, consignes ; envoyé la veille à 18 h, par email et notification (pas de SMS en V1) |
| Nouvelle pièce demandée | Candidat | Un document est à renvoyer pour votre demande | Document concerné, motif, message du propriétaire, date limite (7 jours), bouton « Envoyer le document » |
| Pièce non renvoyée | Candidat | Votre demande pour le box \[référence\] est annulée | Document non reçu dans les 7 jours, lien vers les box libres |

**Notifications ajoutées** : « Nouvelle demande de visite le 14 janv. », « Visite confirmée demain à 10 h », « Un document est à renvoyer ».

**Notifications sur le téléphone** : 60 caractères au plus, l'information d'abord. Exemples : « Nouvelle demande pour le box B18 », « Loyer de décembre reçu : 85 € », « Votre quittance de décembre est disponible ».

## Formats

Tous les formats suivent l'usage français, à l'écran comme dans les PDF.

| Élément | Format | Exemple |
| --- | --- | --- |
| Montant | Deux décimales, virgule, espace avant € ; décimales omises dans les titres et notifications si elles valent zéro | 1 250,00 € ; « Loyer reçu : 85 € » |
| Date dans une phrase | Jour, mois en lettres, année si utile | 7 janvier 2027 |
| Date dans un tableau | JJ/MM/AAAA | 07/01/2027 |
| Mois de loyer | Mois en lettres et année | décembre 2026 |
| Heure | 24 heures, « h » | 14 h 30 |
| Surface | Nombre, espace, m² | 6 m² |
| Téléphone | Par paires | 06 43 39 31 47 |
| Référence d'un box | Telle que saisie par le propriétaire | A07, B18 |
| Nom d'une personne | Prénom puis nom | Thomas Leroy |

Les maquettes Figma écrivent les heures « 10h00 » : l'application suit la charte (« 10 h », « 10 h 30 »), sans modifier les maquettes.

Les majuscules ne servent qu'au début des phrases et aux noms propres : « Suivi des paiements », pas « Suivi Des Paiements ».
