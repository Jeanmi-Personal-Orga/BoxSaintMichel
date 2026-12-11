# Pièces du candidat : dépôt, vérification, pièce redemandée

Réponses réelles de l'API locale et email capturé dans Mailpit, le 11 décembre 2026, sur le site de démonstration « Box Saint-Michel » (CFVSCI). Le propriétaire demande le justificatif de domicile (exigé) et l'attestation d'assurance (avant l'entrée). Lucas Moreau dépose sa pièce d'identité et son justificatif ; le propriétaire valide l'une et redemande l'autre.

## Fichiers

| Fichier | Contenu |
| --- | --- |
| [`api/1-pieces-demandees.json`](api/1-pieces-demandees.json) | `PUT /companies/:id/sites/:id/document-requirements` : la pièce d'identité en tête, toujours exigée. |
| [`api/1b-rib-refuse.json`](api/1b-rib-refuse.json) | Le RIB demandé : 400, pas de données bancaires pendant la bêta. |
| [`api/1c-page-publique.json`](api/1c-page-publique.json) | `GET /public/sites/box-saint-michel` : la liste `documents`. |
| [`api/2-piece-identite.json`](api/2-piece-identite.json) | `POST /me/applications/:id/documents?type=ID_DOCUMENT&validUntil=2031-08-14&consent=1` (201). |
| [`api/2b-sans-accord.json`](api/2b-sans-accord.json) | Premier dépôt sans l'accord RGPD : 400 `CONSENT_REQUIRED`. |
| [`api/2c-piece-expiree.json`](api/2c-piece-expiree.json) | Date de validité passée : 400 `DOCUMENT_EXPIRED` sous le champ. |
| [`api/2d-piece-non-demandee.json`](api/2d-piece-non-demandee.json) | Un Kbis que le site ne demande pas : 400 `DOCUMENT_NOT_ASKED`. |
| [`api/2e-justificatif.json`](api/2e-justificatif.json) | Le justificatif en PDF (l'accord est déjà donné). |
| [`api/3-validation.json`](api/3-validation.json) | `POST /companies/:id/documents/:id/validate`. |
| [`api/3b-acceptation-bloquee.json`](api/3b-acceptation-bloquee.json) | Accepter avec une pièce à vérifier : 409 `DOCUMENTS_NOT_VALIDATED`. |
| [`api/4-piece-redemandee.json`](api/4-piece-redemandee.json) | `POST /companies/:id/applications/:id/document-requests` : motif, message, échéance à 7 jours. |
| [`api/5-suivi-candidat.json`](api/5-suivi-candidat.json) | `documents` dans `GET /me/applications` : pièces demandées, accord, pièces, demande ouverte. |
| [`api/5b-suivi-apres-renvoi.json`](api/5b-suivi-apres-renvoi.json) | Après le renvoi : la demande passe en FULFILLED, la nouvelle pièce est à vérifier. |
| [`api/6-detail-proprietaire.json`](api/6-detail-proprietaire.json) | Détail de la demande côté propriétaire : `documents`, `documentRequests`, `askedDocuments`. |
| [`emails/piece-redemandee-candidat.eml`](emails/piece-redemandee-candidat.eml) | « Une pièce est à renvoyer pour le box B16 » : pièce, motif, message, date, lien « Envoyer la pièce ». |
| [`fichiers/nette.png`](fichiers/nette.png), [`fichiers/floue.png`](fichiers/floue.png), [`fichiers/justificatif.pdf`](fichiers/justificatif.pdf) | Fichiers de test : la photo floue est refusée par le navigateur, la nette passe. |

## Les pages

| Adresse | Rôle |
| --- | --- |
| Site, côté propriétaire | « Pièces demandées aux candidats » : un interrupteur par pièce, « Avant la décision » ou « Avant l'entrée ». |
| `/espace` | Alerte « Il manque : … » ou « … vous redemande : … » avec « Envoyer mes pièces » ; carte « Pièces transmises ». |
| `/espace/demandes/<id>/pieces` | « Vos pièces » : une ligne par pièce (à envoyer, en vérification, validée, à renvoyer), Importer, Remplacer, Retirer. Encadré « Vos documents et vos données » avec l'accord à cocher. |
| Demande, côté propriétaire | Chaque pièce demandée : reçue ou non, « Valider », « Redemander » (motif et message). |
| Demande envoyée (W8) | Étape « Vos pièces » et bouton « Envoyer mes pièces » quand le site en demande. |

## Règles

- **Pièce d'identité** : toujours demandée, avec sa date de fin de validité ; refusée si elle est passée.
- **Photo floue** : mesurée dans le navigateur avant l'envoi (variance du laplacien sur l'image réduite à 800 px, seuil 40). Le conseil : poser la pièce à plat, en pleine lumière, ou envoyer un PDF. L'API ne décode pas les images.
- **Accord RGPD** : exigé au premier dépôt, daté sur la demande (`documentsConsentAt`).
- **Chiffrement** : pièce d'identité et justificatif de domicile chiffrés sur le disque (AES-256), comme avant.
- **Remplacement** : une nouvelle pièce remplace la précédente (fichier supprimé), sauf si elle est validée.
- **Pièce redemandée** : la pièce déposée passe en « à renvoyer ». Sans nouvelle pièce sous 7 jours, la tâche de 3 h annule la demande et libère le box.
- **Acceptation** : refusée tant qu'une pièce déposée n'est pas validée. Une pièce exigée jamais envoyée ne bloque pas : le propriétaire peut l'avoir reçue autrement. Le candidat et le propriétaire la voient comme manquante.
