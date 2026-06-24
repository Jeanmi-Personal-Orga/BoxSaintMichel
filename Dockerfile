# ===== Stage 1: Install dependencies =====
FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --only=production

# ===== Stage 2: Build =====
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY apps/web apps/web
COPY apps/api apps/api
COPY tsconfig.json ./

RUN npm run build --if-present

# ===== Stage 3: Production =====
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 boxsaintmichel

COPY --from=deps /app/node_modules /app/node_modules
COPY --from=builder /app/dist /app/dist
COPY package.json /app/

USER boxsaintmichel

EXPOSE 3000

CMD ["node", "dist/api/server.js"]
