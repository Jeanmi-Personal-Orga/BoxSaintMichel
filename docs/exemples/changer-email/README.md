# Changer son adresse email (W20)

Depuis « Paramètres » (propriétaire, gestionnaire, associé) ou « Compte » (locataire), un utilisateur demande une nouvelle adresse. Elle ne remplace l'ancienne qu'une fois ouvert le lien envoyé à la nouvelle.

## Les règles

| Règle | Pourquoi |
| --- | --- |
| Le mot de passe actuel est demandé | Une session laissée ouverte sur un ordinateur partagé ne suffit pas à prendre le compte |
| La nouvelle adresse ne compte qu'une fois le lien ouvert (24 heures, usage unique) | Avec une faute de frappe, le compte n'est pas perdu : on ne pourrait plus se connecter ni recevoir « mot de passe oublié » |
| Une nouvelle demande remplace la précédente ; « Annuler » la retire | Une seule adresse en attente, celle affichée dans les paramètres |
| L'adresse d'un autre compte est refusée (409), comme à l'inscription | Une adresse, un compte |
| Le lien demande un clic sur « Confirmer » | Les messageries ouvrent parfois les liens pour les vérifier : elles ne doivent pas confirmer à la place de la personne |
| La session reste ouverte ; les fiches locataire du compte prennent la nouvelle adresse | Relances, quittances et code d'accès partent à la bonne adresse |
| L'ancienne adresse est prévenue, avec un lien pour annuler (7 jours) | Si ce n'était pas la personne, « mot de passe oublié » écrirait à la nouvelle adresse et elle perdrait son compte. Le lien remet l'ancienne adresse et déconnecte tous les appareils. Il reste ensuite à choisir un nouveau mot de passe |

## Les fichiers (vrais appels, compte d'essai supprimé ensuite)

| Fichier | Ce qu'il montre |
| --- | --- |
| [`appels.txt`](appels.txt) | Mauvais mot de passe (400), adresse d'un autre compte (409), demande (202, adresse remise en minuscules), `GET /me` avec `pendingEmail`, confirmation, lien réutilisé (400), connexion avec la nouvelle adresse seulement, puis annulation depuis l'ancienne adresse : les sessions sont fermées |
| [`1-confirmation-nouvelle-adresse.eml`](1-confirmation-nouvelle-adresse.eml) | « Confirmez votre nouvelle adresse email », envoyé à la nouvelle adresse |
| [`2-avis-ancienne-adresse.eml`](2-avis-ancienne-adresse.eml) | « Votre adresse email Loumybox a changé », envoyé à l'ancienne, avec « Remettre mon ancienne adresse » |

Les liens des deux emails ont servi : ils ne valent plus rien.
