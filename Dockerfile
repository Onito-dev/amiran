# Amiran — production container (Coolify-compatible)
# Build: npm run build  → dist/ (frontend) + dist/server.cjs (API server)
# Run:   node dist/server.cjs  (listens on $PORT, default 3000)

FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist

# PORT is provided by Coolify at runtime; dotenv loads .env if present
EXPOSE 3000
CMD ["node", "dist/server.cjs"]
