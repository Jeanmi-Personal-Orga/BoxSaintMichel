# ===== Stage 1: Install all dependencies =====
FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci

# ===== Stage 2: Build API =====
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci

COPY apps/api apps/api
COPY tsconfig.json ./

RUN npx prisma generate --schema=apps/api/prisma/schema.prisma
RUN npm run build -w apps/api

# ===== Stage 3: Production =====
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 boxsaintmichel

COPY --from=deps /app/node_modules /app/node_modules
COPY --from=builder /app/node_modules/.prisma /app/node_modules/.prisma
COPY --from=builder /app/apps/api/dist /app/dist
COPY --from=builder /app/apps/api/prisma /app/prisma
COPY --from=builder /app/apps/api/package.json /app/package.json

USER boxsaintmichel

EXPOSE 4000

COPY --from=builder /app/apps/api/prisma/migrations /app/prisma/migrations

CMD ["sh", "-c", "npx prisma migrate deploy --schema=prisma/schema.prisma && npx tsx prisma/seed.ts && node dist/server.js"]
