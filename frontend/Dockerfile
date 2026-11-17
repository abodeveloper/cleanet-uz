# ─────────────────────────────────────────────────────────────
# Cleanet — frontend (Vite SPA) + Caddy (HTTPS, reverse proxy)
# Natija: statik fayllarni tarqatuvchi VA /api ni backendga uzatuvchi
# yagona konteyner. TLS sertifikati avtomatik olinadi.
#
# Build konteksti — MONOREPO ILDIZI, frontend/ emas: `npm run build`
# ichidagi drift-guard testlari (masalan
# modules/orders/utils/warehouse-retrieval.spec.ts) qo'shni backend/ va
# mobile/ manba fayllarini o'qib solishtiradi — ular shu image ichida ham
# mavjud bo'lishi shart, aks holda ENOENT bilan yiqiladi. Shuning uchun
# deploy/docker-compose.yml'da bu Dockerfile `context: ..` bilan chaqiriladi.
# ─────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY backend ./backend
COPY mobile ./mobile
COPY frontend ./frontend

WORKDIR /app/frontend
# OpenUI (@openuidev) o'rnatishda PostHog'ga statistika yuboradi — o'chiq.
ENV OPENUI_TELEMETRY_DISABLED=1
RUN npm ci

# VITE_API_URL berilmaydi — SPA `/api` ni ishlatadi, uni Caddy backendga uzatadi.
RUN npm run build

# ─────────────────────────────────────────────────────────────
FROM caddy:2-alpine
COPY --from=builder /app/frontend/dist /srv
