# Thème sombre et carte « Apparence » (W16)

Le site existe en thème clair et en thème sombre, comme les maquettes « Web · Sombre / D / 01, D / 02, E / 07 ». Le choix se fait dans « Paramètres », carte « Apparence » (maquette « Web / Navigation / 04 »). La même carte est dans « Compte » de l'espace locataire.

| Choix | Effet |
| --- | --- |
| Clair (par défaut) | Thème clair |
| Sombre | Thème sombre |
| Automatique | Suit le réglage de l'appareil, et change avec lui sans recharger la page |

## Comment ça marche

- **Gardé sur l'appareil** : le choix est enregistré dans le navigateur (`localStorage`, clé `loumybox-theme`), comme l'annonce la carte. Il vaut pour toutes les pages et tous les onglets ouverts.
- **Sans flash** : un petit script lancé avant l'affichage pose la classe `dark` sur la page. Elle s'ouvre directement dans le bon thème.
- **Couleurs** : chaque couleur est une variable CSS. Le thème sombre ne fait que leur donner d'autres valeurs (`.dark` dans `apps/web/src/app/globals.css`). Aucune page n'a eu à changer.
- **Hors du site** : les PDF (bail, quittances) et les emails restent en thème clair.

## Fichiers

| Fichier | Ce que c'est |
| --- | --- |
| [`variables.json`](variables.json) | Les 35 variables de couleur des deux thèmes, extraites de `globals.css` |
| [Captures](../../rapport/W16) | Tableau de bord, paiements, site, paramètres, espace locataire, page publique et connexion en thème sombre |
