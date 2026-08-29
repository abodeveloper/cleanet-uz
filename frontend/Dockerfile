# ─────────────────────────────────────────────────────────────
# SmartWash ERP — frontend (Vite SPA) + Caddy (HTTPS, reverse proxy)
# Natija: statik fayllarni tarqatuvchi VA /api ni backendga uzatuvchi
# yagona konteyner. TLS sertifikati avtomatik olinadi.
# ─────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# VITE_API_URL berilmaydi — SPA `/api` ni ishlatadi, uni Caddy backendga uzatadi.
RUN npm run build

# ─────────────────────────────────────────────────────────────
FROM caddy:2-alpine
COPY --from=builder /app/dist /srv
