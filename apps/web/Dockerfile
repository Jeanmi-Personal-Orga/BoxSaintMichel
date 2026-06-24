FROM node:22-alpine
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
RUN npm ci

COPY apps/web apps/web
COPY tsconfig.json ./

ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_DOWNLOAD_TYPES_DIR=0
RUN npm run build -w apps/web

EXPOSE 3000
CMD node apps/web/.next/standalone/apps/web/server.js
