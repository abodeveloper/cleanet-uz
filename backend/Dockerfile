# ─────────────────────────────────────────────────────────────
# Cleanet — backend (NestJS) production image
# 1-bosqich: TypeScript'ni kompilyatsiya qilamiz (dev paketlar bilan)
# 2-bosqich: faqat runtime — kichik va xavfsiz image
# ─────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# `npm run build` prebuild orqali AI sinxronlik guardlarini ham chaqiradi —
# bilim bazasi koddan orqada qolsa image yig'ilmaydi (ataylab shunday).
RUN npm run build
# Yuz orqali kirish: katta SFace modeli repoda yo'q — xesh bilan yuklanadi.
RUN npm run face:models

# ─────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update \
  && apt-get install -y --no-install-recommends tini curl \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/models ./models
COPY docker-entrypoint.sh ./

# uploads/ va storage/ — Docker volume sifatida ulanadi (pastdagi compose).
RUN chmod +x docker-entrypoint.sh && mkdir -p uploads storage

EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--", "./docker-entrypoint.sh"]
