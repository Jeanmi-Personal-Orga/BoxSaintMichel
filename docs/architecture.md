# Architecture technique

## Vue d'ensemble

```
┌─────────────────────────────────────────────────────┐
│                   Client VPN                        │
│           (WireGuard / OpenVPN)                     │
└──────────────────────┬──────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────┐
│              Serveur interne (LAN)                   │
│                                                      │
│  ┌─────────────┐   ┌──────────┐   ┌─────────────┐   │
│  │  Nginx       │   │  MyLoc. │   │  PostgreSQL │   │
│  │  (reverse    │──▶│  Server │◀──│  (DB)       │   │
│  │   proxy)     │   │ (Fastify)  │             │   │
│  └─────────────┘   └────┬─────┘   └─────────────┘   │
│                         │                            │
│  ┌──────────────────────▼─────────────────────────┐  │
│  │  Services externes                              │  │
│  │  ┌─────────────┐  ┌───────────────────────┐    │  │
│  │  │ Google API   │  │ Microsoft Graph API   │    │  │
│  │  │ (Gmail)      │  │ (Outlook / Azure AD)  │    │  │
│  │  └─────────────┘  └───────────────────────┘    │  │
│  └─────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────┘
```

## Stack

| Couche           | Choix retenu              |
|------------------|---------------------------|
| **Backend**      | **Fastify** (Node.js)     |
| **Frontend**     | **Next.js** (React)       |
| **Base de données** | **PostgreSQL**         |
| **Mobile**       | **PWA** puis React Native si besoin |
| **ORM**          | **Prisma**                |
| **Auth**         | NextAuth.js               |
| **PDF**          | Puppeteer                 |
| **Styling**      | Tailwind CSS              |

### Palette

| Usage          | Couleur       | Hex       |
|----------------|---------------|-----------|
| Primaire       | Bleu nuit     | `#0F1B2D` |
| Secondaire     | Bleu pétrole  | `#1F5F6B` |
| Accent         | Beige sable   | `#E8DCCB` |
| Fond           | Gris clair    | `#F3F5F7` |

