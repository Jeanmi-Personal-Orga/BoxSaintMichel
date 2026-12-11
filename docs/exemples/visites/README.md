# Visites : réglages, créneaux, demande, autre créneau, rappel, annulation

Réponses réelles de l'API locale et emails capturés dans Mailpit, le 11 décembre 2026 au soir, sur le site de démonstration « Box Saint-Michel » (CFVSCI). Le propriétaire propose des visites le lundi, le mercredi et le samedi, de 10 h à 12 h et de 14 h à 17 h, 20 minutes chacune, 24 heures à l'avance au moins. Lucas Moreau demande une visite le lundi 14 décembre à 10 h ; le propriétaire lui propose 15 h 20, il accepte puis annule. Une deuxième visite est confirmée par le propriétaire, rappelée la veille, puis annulée par lui.

Les identifiants et adresses email sont ceux de la base de démonstration, supprimés depuis.

## Fichiers

| Fichier | Contenu |
| --- | --- |
| [`api/1-reglages.json`](api/1-reglages.json) | `PUT /companies/:id/sites/:id/visit-settings` : jours ISO (1 = lundi), plages en heure de Paris, durée, délai, consignes. |
| [`api/1b-reglages-invalides.json`](api/1b-reglages-invalides.json) | Aucun jour et une plage à l'envers : 400 avec un message sous chaque champ. |
| [`api/2-creneaux.json`](api/2-creneaux.json) | `GET /public/sites/box-saint-michel/visit-slots`, tronquée aux 8 premiers créneaux. Rien le samedi 12 : moins de 24 heures. |
| [`api/2b-visites-desactivees.json`](api/2b-visites-desactivees.json) | Visites désactivées : 404 `VISITS_DISABLED`. |
| [`api/2c-page-publique.json`](api/2c-page-publique.json) | `GET /public/sites/box-saint-michel` : le champ `visits` qui affiche « Demander une visite ». |
| [`api/3-visite-demandee.json`](api/3-visite-demandee.json) | `POST /public/sites/box-saint-michel/visits` (201, TO_CONFIRM), avec le box B12 et un message. |
| [`api/3b-deja-prevue.json`](api/3b-deja-prevue.json) | Une deuxième visite sur le même site : 409 `VISIT_ALREADY_PLANNED`. |
| [`api/3c-creneau-indisponible.json`](api/3c-creneau-indisponible.json) | 10 h 07, hors de la grille : 409 `SLOT_UNAVAILABLE`. |
| [`api/4-liste-proprietaire.json`](api/4-liste-proprietaire.json) | `GET /companies/:id/visits` : la visite de Lucas et la visite de démonstration passée. |
| [`api/5-autre-creneau.json`](api/5-autre-creneau.json) | `POST …/visits/:id/propose-slot` : RESCHEDULED, `proposedStartsAt`. |
| [`api/6-mes-visites.json`](api/6-mes-visites.json) | `GET /me/visits` côté visiteur. |
| [`api/7-creneau-accepte.json`](api/7-creneau-accepte.json) | `POST /me/visits/:id/accept-slot` : la visite passe à 15 h 20, CONFIRMED. |
| [`api/7b-deja-confirmee.json`](api/7b-deja-confirmee.json) | Confirmer une visite déjà confirmée : 409 `VISIT_NOT_OPEN`. |
| [`api/8-annulee-par-le-visiteur.json`](api/8-annulee-par-le-visiteur.json) | `POST /me/visits/:id/cancel` avec un message. |
| [`api/9-confirmee.json`](api/9-confirmee.json) | `POST …/visits/:id/confirm` sur la deuxième visite. |
| [`api/10-annulee-par-le-proprietaire.json`](api/10-annulee-par-le-proprietaire.json) | `POST …/visits/:id/cancel` côté propriétaire, avec un message. |

## Emails

| Fichier | Destinataire | Objet |
| --- | --- | --- |
| [`emails/demande-proprietaire.eml`](emails/demande-proprietaire.eml) | Propriétaire | Demande de visite le lundi 14 décembre à 10 h 40 |
| [`emails/demande-envoyee-visiteur.eml`](emails/demande-envoyee-visiteur.eml) | Visiteur | Votre demande de visite est envoyée |
| [`emails/autre-creneau-visiteur.eml`](emails/autre-creneau-visiteur.eml) | Visiteur | Un autre créneau vous est proposé |
| [`emails/creneau-accepte-proprietaire.eml`](emails/creneau-accepte-proprietaire.eml) | Propriétaire | Visite confirmée le lundi 14 décembre à 15 h 20 |
| [`emails/annulee-par-le-visiteur-proprietaire.eml`](emails/annulee-par-le-visiteur-proprietaire.eml) | Propriétaire | Visite du lundi 14 décembre annulée |
| [`emails/confirmee-visiteur.eml`](emails/confirmee-visiteur.eml) | Visiteur | Visite confirmée le lundi 14 décembre à 10 h 40 (adresse, consignes) |
| [`emails/rappel-veille-visiteur.eml`](emails/rappel-veille-visiteur.eml) | Visiteur | Rappel : visite demain à 10 h 40 (tâche de 18 h, lancée pour le dimanche 13) |
| [`emails/annulee-par-le-proprietaire-visiteur.eml`](emails/annulee-par-le-proprietaire-visiteur.eml) | Visiteur | Visite du lundi 14 décembre annulée, lien « Choisir un autre créneau » |

Les objets suivent la charte éditoriale (« Emails ajoutés avec les maquettes ») et ses heures : « 10 h », « 14 h 30 ».

## Les pages

| Adresse | Rôle |
| --- | --- |
| `/sites/<slug>` | Bouton « Demander une visite » sous le titre quand le site en propose. Fenêtre : jour, heure, box facultatif, compte (créé sur place) ; puis « Demande de visite envoyée » avec date, heure, lieu et consignes. `?visite=1` ouvre la fenêtre (retour de connexion). |
| Site, côté propriétaire | Section « Visites » : proposer des visites, confirmer soi-même, jours, matin et après-midi, durée, délai minimum, consignes. |
| `/gestion/<société>/demandes?onglet=visites` | Onglet « Visites » de « Demandes et visites » : liste, fiche d'une visite avec « Confirmer la visite », « Proposer un autre créneau », « Annuler la visite ». `&visite=<id>` ouvre la fiche (lien des emails). |
| `/espace` | Carte « Vos visites » : créneau, adresse, « Accepter ce créneau » quand un autre est proposé, « Annuler la visite ». |

## Règles

- **Créneaux** : chaque plage est découpée à la durée d'une visite, en heure de Paris (l'heure d'été est prise en compte). Un créneau à moins du délai minimum, déjà pris ou proposé à un autre visiteur n'est pas proposé. Un visiteur par créneau.
- **Réservation** : le créneau est revérifié dans une transaction sérialisable ; deux visiteurs ne prennent pas le même.
- **Confirmation** : sans « Confirmer chaque visite moi-même », la visite est confirmée d'office et le visiteur reçoit tout de suite l'adresse et les consignes.
- **Une visite à la fois** par visiteur et par site.
- **Rappel** : la veille à 18 h, par email, pour les visites confirmées, une seule fois (`reminderSentAt`). Accepter un autre créneau remet le rappel à zéro.
- **Visites passées** : PAST dès leur fin (à la lecture), et en base chaque nuit à 1 h. Elles restent 30 jours dans les listes.
