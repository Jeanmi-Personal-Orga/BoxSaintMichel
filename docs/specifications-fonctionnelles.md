# Spécifications fonctionnelles — MyLocation


- Compte admin par défaut (seed) : **`admin@admin.fr`** / **`admin1234`**
- Ce compte est créé lors du premier `db:seed`
- Il permet de gérer l'ensemble des sites, dossiers et utilisateurs
- L'email et le mot de passe sont configurables via les variables d'environnement (`ADMIN_EMAIL`, `ADMIN_PASSWORD`)
- Le mot de passe est hashé en base de données (bcrypt / argon2)

## 1. Authentification

### 1.1 Connexion Microsoft
- Utilisation du protocole OAuth 2.0 via Microsoft Entra ID (Azure AD)
- L'utilisateur se connecte avec son compte Microsoft professionnel ou personnel
- Les tokens d'accès et de rafraîchissement sont stockés côté serveur (session sécurisée)
- Déconnexion possible depuis l'interface

### 1.2 Connexion Google (messagerie)
- OAuth 2.0 via Google Identity Platform
- Utilisé exclusivement pour la synchronisation email (Gmail API)
- Scope limité à `https://mail.google.com/` ou `https://www.googleapis.com/auth/gmail.readonly`

## 2. Gestion multi-sites et lieux

### 2.1 Multi-sites
- L'application permet de gérer **plusieurs sites** (résidences / propriétés distinctes)
- Exemples : "Résidence Saint-Michel Paris", "Résidence Saint-Michel Lyon", "Bâtiment A"
- Chaque site est indépendant : ses propres dossiers, locataires, emails
- Un utilisateur peut voir et gérer tous les sites auxquels il a accès
- Interface de navigation : Sites > Dossiers > Locataire

### 2.2 Sélection d'un site
- Page d'accueil avec la liste des sites
- Sélection d'un site pour voir ses dossiers
- Possibilité de filtrer/chercher un site par nom, adresse

### 2.3 Création de dossiers
- Un dossier représente un box ou un appartement
- Chaque dossier contient :
  - **Nom** (obligatoire)
  - **Site** (obligatoire, lié à un site parent)
  - **Photo ou icône** (optionnel, pour identifier visuellement le dossier)
  - **Code d'accès** (optionnel, hashé en base de données — voir section sécurité)

## 3. Visualisation des locations (/louer)

### 3.1 Page `/louer`
Liste de tous les box / appartements actuellement loués, avec :

| Champ               | Description                           |
|---------------------|---------------------------------------|
| Box / Appartement   | Nom du dossier                        |
| Locataire           | Nom du locataire actuel               |
| Date d'entrée       | Date d'emménagement du locataire      |
| Date de fin         | Date de fin du bail (si connue)       |
| Montant du loyer    | Loyer mensuel en €                    |
| Dépôt de garantie   | Montant du dépôt de garantie en €     |

- Filtrage par site, par statut (en cours / terminé), par date
- Tri possible sur chaque colonne
- Vue détaillée d'un bail au clic

### 3.2 États d'un dossier
- **Libre** : pas de locataire actif
- **Occupé** : locataire en cours
- **En attente** : signature du bail en cours

## 4. Fiches locataires

### 4.1 Contenu de la fiche
- Nom / Prénom
- Téléphone
- Email
- RIB (Relevé d'Identité Bancaire) — **chiffré** avec mot de passe utilisateur (voir sécurité)

### 4.2 Actions possibles
- Créer une fiche locataire
- Modifier une fiche existante
- Associer un locataire à un ou plusieurs dossiers
- Historique des locations par locataire

## 5. Import / Export PDF

### 5.1 Import
- Téléchargement de fichiers PDF (baux, avenants, etc.)
- Association à un dossier spécifique
- Indexation et stockage sur le serveur
- Possibilité d'importer plusieurs PDFs en une fois

### 5.2 Export
- Génération d'un PDF récapitulatif par dossier
- Export de la fiche locataire au format PDF
- Export de la page `/louer` (ou d'une sélection) au format PDF

## 6. Messagerie en temps réel

### 6.1 Comptes supportés
- **Gmail** via Google API
- **Outlook / Exchange** via Microsoft Graph API

### 6.2 Fonctionnalités
- Visualisation des emails dans l'interface
- Synchronisation en temps réel (Webhooks ou polling périodique)
- Filtrage automatique : détection des emails liés à un dossier (par objet, expéditeur, etc.)
- Association manuelle d'un email à un dossier
- Notification pour les nouveaux emails


## 8. Gestion des photos

### 8.1 Import
- Téléchargement de photos (PNG, JPEG, WebP)
- Association à un dossier ou à un locataire
- Redimensionnement automatique à l'upload
- Affichage dans la galerie du dossier
- Stockage sur le serveur ou dans un bucket cloud

### 8.2 Icônes de dossier
- Possibilité de définir une photo ou une icône代表 pour chaque dossier
- Affichée dans la liste des dossiers et la page `/louer`

## 9. Codes d'accès par dossier

### 9.1 Fonctionnement
- L'utilisateur peut définir un code d'accès pour un dossier
- Le code est **hashé** en base de données (bcrypt ou argon2)
- Le code peut être partagé à des tiers (ex: locataire pour accéder à ses documents)
- À la saisie du code, l'utilisateur accède au dossier sans être connecté

### 9.2 Sécurité
- Hachage avec sel individuel (bcrypt coût 12+)
- Pas de stockage en clair
- Rate limiting sur la tentative de code (5 tentatives avant blocage temporaire)

## 10. Connexion VPN et serveur interne

- L'application est hébergée sur un serveur interne
- Un accès VPN (WireGuard ou OpenVPN) est requis pour se connecter au réseau distant
- L'application n'est pas exposée sur Internet public
- L'accès VPN est géré par l'administrateur du système
