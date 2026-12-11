# Page publique et demande de location : exemples

Réponses réelles de l'API locale et emails capturés dans Mailpit, le 11 décembre 2026, sur le site de démonstration « Box Saint-Michel » (CFVSCI). Le candidat Lucas Moreau demande le box B17. Les identifiants changent d'un essai à l'autre.

## Fichiers

| Fichier | Contenu |
| --- | --- |
| [`api/1-site.json`](api/1-site.json) | `GET /public/sites/box-saint-michel` : nom, adresse, description, mode de location, société. |
| [`api/2-box-libres.json`](api/2-box-libres.json) | `GET …/units` : box libres seulement, sans locataire ni code (3 premiers). |
| [`api/3-demande-envoyee.json`](api/3-demande-envoyee.json) | `POST …/applications` (201) avec la date d'entrée et l'usage. |
| [`api/3b-date-passee.json`](api/3b-date-passee.json) | Même envoi avec une date passée : 400, le message va sous le champ. |
| [`api/3c-box-plus-libre.json`](api/3c-box-plus-libre.json) | Le même box une seconde fois : 409 `UNIT_NOT_AVAILABLE`. |
| [`api/4-demande-cote-proprietaire.json`](api/4-demande-cote-proprietaire.json) | `GET /companies/:id/applications/:id` (extrait) : le propriétaire voit la date et l'usage. |
| [`emails/nouvelle-demande-proprietaire.eml`](emails/nouvelle-demande-proprietaire.eml) | « Nouvelle demande pour le box B17 », envoyé au propriétaire et au gestionnaire. |
| [`emails/mot-de-passe-oublie.eml`](emails/mot-de-passe-oublie.eml) | « Changer votre mot de passe Loumybox » (jeton remplacé par `<jeton>`). |

## Les pages

| Adresse | Rôle |
| --- | --- |
| `/sites/<slug>` | Page publique, rendue par le serveur : adresse et mode, surfaces et fourchette de prix, grille des box libres, fiche du box choisi, accès. 404 si le site n'est pas publié. |
| `/sites/<slug>/demande?box=<id>&etape=1` | 1. Votre box : date d'entrée souhaitée et usage, facultatifs. |
| `…&etape=2` | 2. Votre compte : création (avec téléphone, confirmation du mot de passe et conditions), ou, connecté, vérification du nom et du téléphone. « Se connecter » ramène ici. |
| `…&etape=3` | 3. Paiement : virement, chèque ou espèces (prélèvement affiché, indisponible pendant la bêta), montant à l'entrée, envoi. Puis « Demande envoyée » et les étapes suivantes. |
| `/mot-de-passe-oublie` | Adresse email, puis « si un compte existe… » : la réponse ne dit jamais si l'adresse a un compte. |
| `/mot-de-passe/<jeton>` | Nouveau mot de passe et confirmation. Le lien vaut une heure et une seule fois ; toutes les sessions sont fermées. |

La saisie du tunnel reste dans l'onglet (`sessionStorage`). Elle survit à un rechargement ou à une connexion, et le nom et le téléphone sont repris pour une autre demande.

## Règles

- **Box libres seulement** : un box demandé passe en attente et disparaît de la page. Deux demandes simultanées ne passent pas : la seconde reçoit `UNIT_NOT_AVAILABLE`.
- **Date d'entrée** : `desiredStartDate` (AAAA-MM-JJ), facultative ; une date passée est refusée (heure de Paris).
- **Usage** : `usage`, 200 caractères au plus, facultatif.
- **Mot de passe oublié** : `POST /auth/password/forgot` répond toujours 204. Un nouveau lien remplace les précédents. `POST /auth/password/reset` refuse un lien utilisé, remplacé ou expiré (`RESET_LINK_INVALID`). Les deux routes ont la limite de la connexion : 10 par 15 minutes et par adresse IP.
