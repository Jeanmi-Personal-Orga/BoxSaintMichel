# Envoi des emails

Tous les emails de Loumybox partent par SMTP avec Nodemailer, dans une mise en page commune. En local, Mailpit les reçoit sans rien envoyer : http://localhost:8025. En production, ils partent par le service choisi au ticket #5 (Brevo, Postmark, Scaleway TEM ou un autre service SMTP).

Les fichiers de ce dossier sont de vrais emails, envoyés le 11 décembre 2026 par `npm run emails:apercu` (données de la démo ABCSCI) et relevés dans Mailpit. Chaque email existe en `.eml` (le message complet, en-têtes et pièce jointe compris) et en `.html` (le rendu).

| Fichier | Email | Expéditeur |
| --- | --- | --- |
| `1-demande-acceptee` | Votre demande pour le box A08 est acceptée | ABCSCI via Loumybox |
| `2-quittance` | Quittance de loyer – décembre 2026 – box A03 (PDF joint) | ABCSCI via Loumybox |
| `3-relance-niveau-3` | Loyer de décembre 2026 : merci de régulariser | ABCSCI via Loumybox |
| `4-visite-confirmee` | Visite confirmée le jeudi 14 janvier à 10 h | ABCSCI via Loumybox |
| `5-mot-de-passe` | Changer votre mot de passe Loumybox | Loumybox |

## Aperçu de tous les modèles

```sh
docker compose exec -w /app/apps/api api npm run emails:apercu [-- adresse@exemple.fr]
```

La commande envoie un exemple des 15 modèles par le vrai transport. En local, ils arrivent dans Mailpit, dont l'onglet « HTML Check » note la compatibilité avec les messageries. En production, avec une vraie adresse, elle sert à vérifier l'arrivée en boîte de réception.

## Mise en page et en-têtes

- **Mise en page** (`apps/api/src/emails/layout.ts`) :
  - une colonne de 600 px, styles écrits en ligne ;
  - couleurs de la charte (fond beige, bouton pétrole) ;
  - l'action principale de l'email en bouton ;
  - un aperçu (la première phrase) et un pied qui dit qui écrit et pourquoi on reçoit l'email.
  - Les modèles n'écrivent que le contenu, la mise en page est ajoutée à l'envoi.
- **Texte brut** : chaque email a sa version texte, avec le même pied. Un email sans version texte est plus souvent classé en spam.
- **Expéditeur** : les emails aux candidats, visiteurs et locataires partent au nom de la société, « ABCSCI via Loumybox », avec l'adresse d'envoi de Loumybox. Les réponses vont à la société (`Reply-To`). Les emails au propriétaire et les emails du compte partent de « Loumybox ».
- **`Auto-Submitted: auto-generated`** : les répondeurs automatiques ne répondent pas aux emails automatiques. Les emails écrits par une personne n'ont pas cet en-tête : message d'un locataire, email écrit par le propriétaire depuis « Documents et emails ».
- **Message-ID** : sur le domaine d'envoi (`@loumybox.fr`).

## Production

Variables à saisir dans Dokploy (voir `.env.example`) :

| Variable | Exemple | Rôle |
| --- | --- | --- |
| `SMTP_HOST` | `smtp-relay.exemple.com` | Serveur du service. Obligatoire en production : l'API refuse de démarrer sans. |
| `SMTP_PORT` | `587` | 587 (STARTTLS) par défaut en production, ou 465 (TLS direct). |
| `SMTP_SECURE` | `true` | Seulement pour le port 465 : TLS dès la connexion. |
| `SMTP_USER`, `SMTP_PASSWORD` | identifiants du service | Avec des identifiants, TLS est exigé : jamais d'envoi en clair. |
| `MAIL_FROM` | `Loumybox <no-reply@loumybox.fr>` | Adresse d'envoi, sur le domaine vérifié chez le service. |
| `DKIM_DOMAIN`, `DKIM_SELECTOR`, `DKIM_PRIVATE_KEY` | `loumybox.fr`, `loumybox`, clé PEM | Signature DKIM par l'API, seulement si le service ne signe pas lui-même. La plupart signent eux-mêmes. |

### Enregistrements DNS du domaine

Pour que les emails arrivent en boîte de réception et pas en spam, le domaine d'envoi doit prouver que le service a le droit d'envoyer pour lui. Les valeurs exactes sont données par le service choisi.

| Type | Nom | Valeur (exemple) | Rôle |
| --- | --- | --- | --- |
| TXT | `loumybox.fr` | `v=spf1 include:<domaine du service> ~all` | **SPF** : les serveurs du service peuvent envoyer pour `loumybox.fr`. |
| TXT ou CNAME | `<sélecteur>._domainkey.loumybox.fr` | clé publique fournie par le service | **DKIM** : chaque email est signé, la signature prouve qu'il n'a pas été modifié. |
| TXT | `_dmarc.loumybox.fr` | `v=DMARC1; p=none; rua=mailto:dmarc@loumybox.fr` | **DMARC** : ce que font les messageries d'un email qui échoue. Commencer à `p=none` et lire les rapports quelques semaines, puis passer à `p=quarantine`. |
| MX | `loumybox.fr` | serveur de réception du service | Réception sur les adresses des sociétés (W12) : le service relaie chaque email reçu à `POST /webhooks/inbound-email`. |

### Vérifier avant d'ouvrir aux bêta-testeurs

1. Le service indique le domaine comme vérifié (SPF et DKIM au vert).
2. Envoyer l'aperçu à une adresse de test (par exemple mail-tester.com, ou une boîte Gmail et une Outlook) : `npm run emails:apercu -- adresse@exemple.fr`.
3. Dans Gmail, « Afficher l'original » doit montrer `SPF: PASS`, `DKIM: PASS` et `DMARC: PASS`.
4. Les quittances, relances et invitations arrivent dans la boîte de réception, pas dans les spams ni dans « Promotions ».
