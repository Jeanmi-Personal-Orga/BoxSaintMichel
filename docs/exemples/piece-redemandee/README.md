# Pièce redemandée : la demande est prolongée (W15)

Une demande de location expire 7 jours après son envoi si le propriétaire n'a pas décidé. Le propriétaire peut redemander une pièce, par exemple une pièce d'identité floue. Le candidat a alors 7 jours pour la renvoyer.

Avant W15, une pièce redemandée le 6e jour laissait 7 jours au candidat, mais la demande expirait quand même le lendemain. L'échéance est maintenant gardée sur la demande (`Application.expiresAt`). Une pièce redemandée la repousse jusqu'au délai donné au candidat. Elle n'est jamais avancée : si la demande avait déjà plus de temps, elle le garde.

| Moment | Échéance de la demande |
| --- | --- |
| Envoi | 7 jours après l'envoi |
| Pièce redemandée | Le délai du candidat (`dueAt`, 7 jours après la redemande), s'il est plus tard |
| Pièce pas renvoyée à temps | La demande est annulée, comme avant (tâche de 3 h) |

Le propriétaire voit la nouvelle date dans la liste des demandes (« Expire dans 7 jours ») et sur la fiche (« Sans réponse, cette demande expire le … »). Le candidat la voit dans le suivi de sa demande.

| Fichier | Ce que c'est |
| --- | --- |
| [`appels.txt`](appels.txt) | Demande de Lucas Moreau (B18) sur la démo : échéance avant et après la redemande, côté propriétaire et côté candidat |
| [`email-piece-redemandee.eml`](email-piece-redemandee.eml) | Email reçu par le candidat, avec le délai pour renvoyer la pièce |

Les libellés des pièces (« Pièce d’identité », « Attestation d’assurance ») utilisent maintenant l'apostrophe typographique, comme le reste de l'interface.
