# syntax=docker/dockerfile:1
# Une seule image en plusieurs étapes : « dev » pour docker compose, la dernière pour Dokploy (ARM64).
FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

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

# Développement : le code est monté depuis la machine, next dev recharge à chaque modification.
FROM deps AS dev
# Points de montage des volumes de docker-compose.yml, créés ici pour appartenir à node.
RUN mkdir -p apps/web/node_modules
EXPOSE 3000

FROM deps AS build
COPY --chown=node:node packages/shared packages/shared
COPY --chown=node:node packages/config packages/config
COPY --chown=node:node apps/web apps/web
RUN npm run build -w apps/web

# Production : sortie « standalone » de Next.js, sans les dépendances de développement.
FROM base AS prod
ENV NODE_ENV=production
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static apps/web/.next/static
COPY --from=build /app/apps/web/public apps/web/public
USER node
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "apps/web/server.js"]
