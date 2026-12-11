# E1 — Envoi des emails par un service SMTP, avec modèles

Branche `feat/e1-envoi-emails`. Ticket #24.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Invitations, quittances et relances arrivent en boîte de réception, pas en spam | Tout ce qui dépend de l'application est en place : mise en page commune, version texte, envoi au nom de la société, en-têtes, SMTP avec TLS et identifiants, signature DKIM possible. Les enregistrements DNS et la vérification sur de vraies messageries sont documentés. Ils attendent le domaine et le choix du service (#5). |

- **Mise en page commune** (`emails/layout.ts`), ajoutée par le transport à l'envoi :
  - document HTML complet, colonne de 600 px, styles en ligne aux couleurs de la charte ;
  - l'action principale en bouton ;
  - un aperçu (première phrase) et un pied qui dit qui écrit et pourquoi on reçoit l'email.
  - La version texte reçoit le même pied.
  - Les 15 modèles en profitent sans changer d'écriture.
- **Au nom de la société** (charte éditoriale) : les emails aux candidats, visiteurs et locataires partent de « ABCSCI via Loumybox ».
  - Avant : seuls la quittance, les relances et les emails écrits depuis la page « Documents et emails » le faisaient.
  - Maintenant aussi : demande acceptée ou refusée, pièce à renvoyer, invitation à l'espace locataire et tous les emails de visite.
  - Le message d'un locataire part de « Thomas Leroy via Loumybox ».
- **En-têtes** : `Auto-Submitted: auto-generated` sur les emails automatiques, pour que les répondeurs ne répondent pas. Il est absent des emails écrits par une personne.
- **Transport SMTP** (`emails/mailer.ts`, `config.ts`) :
  - identifiants, TLS exigé avec des identifiants, port 465 ou STARTTLS ;
  - connexions réutilisées, délais d'attente ;
  - signature DKIM facultative ;
  - `SMTP_HOST` obligatoire en production.
- **Aperçu** : `npm run emails:apercu` envoie un exemple des 15 modèles par le vrai transport.
- **Tests** : `emails/layout.test.ts`, 7 tests (bouton, échappement, aperçu, pied, options SMTP, DKIM). Les tests en base vérifient aussi l'expéditeur des emails de pièce à renvoyer et de visite confirmée.

## Vérifications

- **Tests** : 94 unitaires API et 218 en base passent. Les 3 parcours de bout en bout passent aussi. Lint, types et Prettier sont propres.
- **Aperçu** : les 15 emails sont arrivés dans Mailpit. Son « HTML Check » donne 85 à 88 % de propriétés CSS prises en charge partout et moins de 2 % non prises en charge ; le reste l'est en partie, surtout par Outlook. Aucune ne porte le contenu.
- **En-têtes relevés** :
  - `From: ABCSCI via Loumybox <no-reply@loumybox.fr>` ;
  - `Reply-To` vers la société ;
  - `Message-ID` sur `loumybox.fr` ;
  - `multipart/alternative` (texte et HTML).

## Captures

| | |
| --- | --- |
| ![Demande acceptée](E1/1-demande-acceptee.png) | ![Quittance](E1/2-quittance.png) |
| Demande acceptée : l'action en bouton | Quittance, PDF joint |
| ![Relance](E1/3-relance-niveau-3.png) | ![Téléphone](E1/6-quittance-telephone.png) |
| Relance niveau 3 | Quittance sur téléphone |

## Exemples

`docs/exemples/envoi-emails` contient :

- 5 emails réels (`.eml` et `.html`) ;
- un README : variables de production, enregistrements DNS (SPF, DKIM, DMARC, MX), vérifications avant la bêta.

## Points ouverts

- **Domaine et service** (#5) : réserver le domaine, choisir le service, saisir les variables dans Dokploy, publier SPF, DKIM et DMARC. Ensuite seulement, on pourra vérifier « en boîte de réception, pas en spam » sur Gmail et Outlook, avec la liste du README.
- **Réception** (E2, #25) : brancher le relais du service sur `POST /webhooks/inbound-email`, et remplacer le secret partagé par la signature du service.
- **Dans un vrai client** : la mise en page n'a été vue que dans un navigateur et avec l'analyse de Mailpit. Il faudra la vérifier dans Outlook et Gmail une fois le service branché.
