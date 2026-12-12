# Tests de bout en bout

Les parcours clés du site, joués dans Chromium par [Playwright](https://playwright.dev) sur la stack Docker. [`resultat.txt`](resultat.txt) est la sortie réelle d'un passage, le 11 décembre 2026.

## Les parcours

| Fichier | Parcours |
| --- | --- |
| `e2e/tests/proprietaire.spec.ts` | **Propriétaire** : il s'inscrit, fait la prise en main (société, site, box C01), crée le bail d'un nouveau locataire, l'active, puis marque le dépôt de garantie comme reçu (chèque) : le lien « Reçu » apparaît. |
| `e2e/tests/candidat.spec.ts` | **Candidat** : il demande le box B01 sur la page publique du site, crée son compte, choisit le chèque, envoie sa pièce d'identité. Le propriétaire valide la pièce et accepte la demande, dans un autre navigateur. Le candidat signe son bail. |
| `e2e/tests/locataire.spec.ts` | **Locataire** : le propriétaire l'invite depuis sa fiche. Il ouvre le lien de l'email (lu dans Mailpit), crée son accès, retrouve son code d'accès, télécharge sa quittance et la voit dans ses documents. |
| `e2e/tests/emails.spec.ts` | **Emails rangés** : le service d'emails remet un email de Sophie Bernard à l'adresse de la société. Il apparaît dans la section « Emails » de la fiche de son box, et s'ouvre dans « Documents et emails ». |
| `e2e/tests/compte.spec.ts` | **Paramètres** : le propriétaire modifie son nom, puis son téléphone (un numéro invalide est refusé). Il change son mot de passe (l'actuel faux est refusé), reste connecté, se déconnecte et se reconnecte avec le nouveau. |

Chaque parcours crée ses propres comptes (adresses `…@e2e.loumybox.fr`) et sa propre société. Il ne touche pas aux comptes de démonstration et peut être relancé autant de fois qu'on veut. Le candidat et le locataire partent d'une société préparée par l'API (`e2e/tests/outils.ts`) : seul ce que le parcours vérifie passe par le navigateur.

## Lancer

```sh
docker compose up -d --wait          # site :3000, API :4000, Mailpit :8025
npx -w e2e playwright install chromium   # une fois
npm run e2e                          # tous les parcours, en parallèle
npm run e2e -- candidat              # un seul
npx -w e2e playwright show-report    # rapport HTML, avec la trace d'un échec
```

- **Adresses** : `E2E_WEB_URL`, `E2E_API_URL` et `E2E_MAILPIT_URL` changent celles par défaut.
- **Compilation** : avant les parcours, `e2e/global-setup.ts` visite chaque page une fois. Le site de développement les compile ainsi avant que les attentes ne commencent.
- **Limite d'inscriptions** : l'API accepte 10 inscriptions par adresse IP en 15 minutes, et un passage en fait 7. Au-delà, `docker compose restart api` remet le compteur à zéro.

## En CI

Le job `compose` de `.github/workflows/ci.yml` lance la stack, les migrations, le seed et les tests. Il installe ensuite Chromium et joue les parcours, à chaque pull request. En cas d'échec, le rapport et les traces sont joints au job (`parcours-e2e`, 7 jours).
