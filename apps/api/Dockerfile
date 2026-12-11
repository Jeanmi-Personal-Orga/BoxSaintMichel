# syntax=docker/dockerfile:1
# Une seule image en plusieurs étapes : « dev » pour docker compose, la dernière pour Dokploy (ARM64).
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS deps
# L'utilisateur node prend l'uid de la machine (1000 par défaut) : les fichiers créés dans le dépôt monté lui appartiennent.
ARG HOST_UID=1000
ARG HOST_GID=1000
RUN groupmod -o -g "$HOST_GID" node && usermod -o -u "$HOST_UID" -g "$HOST_GID" node && chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json .npmrc ./
COPY --chown=node:node apps/api/package.json apps/api/
COPY --chown=node:node apps/web/package.json apps/web/
COPY --chown=node:node apps/mobile/package.json apps/mobile/
COPY --chown=node:node packages/shared/package.json packages/shared/
COPY --chown=node:node packages/config/package.json packages/config/
COPY --chown=node:node e2e/package.json e2e/
RUN npm ci

# Développement : le code est monté depuis la machine, node --watch recharge à chaque modification.
FROM deps AS dev
# Points de montage des volumes de docker-compose.yml, créés ici pour appartenir à node.
RUN mkdir -p apps/api/node_modules
ENV NODE_ENV=development
EXPOSE 4000

# Production : dépendances d'exécution seulement, migrations appliquées au démarrage.
FROM base AS prod-deps
COPY package.json package-lock.json .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/config/package.json packages/config/
COPY e2e/package.json e2e/
RUN npm ci --workspace apps/api --omit=dev

FROM base AS prod
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY package.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npx -w apps/api prisma generate
# Fichiers des documents : monter ici le volume persistant (Dokploy, sur le SSD).
ENV FILES_DIR=/data/files
RUN mkdir -p /data/files && chown node:node /data/files
USER node
EXPOSE 4000
WORKDIR /app/apps/api
CMD ["npm", "start"]
