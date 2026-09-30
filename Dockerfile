# syntax=docker/dockerfile:1
# Amirant — production container (Coolify-compatible)
# Build: npm run build  → dist/ (frontend) + dist/server.cjs (API server)
# Run:   node dist/server.cjs  (listens on $PORT, default 3000)

FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
# The cache mount keeps downloaded tarballs across deploys, so an evicted layer
# cache no longer means re-downloading ~380 packages from the registry.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --prefer-offline

COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
# Runtime deps only. React/Vite/Tailwind/TypeScript are bundled into dist/ at
# build time, so this installs a few dozen packages instead of ~366.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund --prefer-offline

COPY --from=builder /app/dist ./dist

# PORT is provided by Coolify at runtime; dotenv loads .env if present
EXPOSE 3000
CMD ["node", "dist/server.cjs"]
