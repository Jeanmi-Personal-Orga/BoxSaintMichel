# Paramètres du compte : nom, téléphone, mot de passe

La page « Paramètres » de l'espace propriétaire (`/gestion/<société>/compte`, maquette « Web / Navigation / 04 – Paramètres ») permet de modifier son nom, son téléphone et son mot de passe. Le nom et le téléphone apparaissent sur les quittances et les emails envoyés aux locataires.

[`appels.txt`](appels.txt) contient les réponses réelles de l'API, relevées le 12 décembre 2026 sur un compte créé pour l'occasion. Les jetons et l'identifiant sont masqués.

| Route | Effet |
| --- | --- |
| `PATCH /me` | Prénom, nom, téléphone (`null` le retire). Renvoie le profil comme `GET /me`. L'email ne se change pas ici (400) |
| `POST /me/password` | Avec le mot de passe actuel. Le nouveau suit la règle de V1 (8 caractères, dont un chiffre) et doit être différent de l'actuel |

## Ce qui se passe au changement de mot de passe

1. **Vérification** : l'API vérifie le mot de passe actuel. S'il est faux, elle répond 400 avec un détail sur `currentPassword`, et l'erreur s'affiche sous le champ. Les essais sont limités à 10 par 15 minutes.
2. **Fermeture des sessions** : toutes les sessions de l'utilisateur sont supprimées, sur tous ses appareils, et l'action est inscrite au journal (`PASSWORD_CHANGED`).
3. **Nouvelle session** : la réponse contient de nouveaux jetons. Sur le web, le relais `/api/proxy` les range dans les cookies httpOnly et ne renvoie à la page que `{ "ok": true }`. On reste donc connecté sur l'appareil qui a fait le changement.
4. **Autres appareils** : leur ancien jeton est simplement inconnu (401). Ils se reconnectent avec le nouveau mot de passe.

Les sessions sont supprimées, et non marquées révoquées. Un jeton révoqué qui revient est pris pour un vol, et toutes les sessions sont alors fermées, y compris la nouvelle. La réinitialisation par email (mot de passe oublié) suit maintenant la même règle.
