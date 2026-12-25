#!/bin/bash
# ─────────────────────────────────────────────────────────────
# GitHub Actions CI/CD orqali chaqiriladigan deploy skripti.
# Faqat SHU skript ishga tushishi mumkin — authorized_keys'da
# `command=` bilan cheklangan (deploy/README-CI.md ga qarang).
# ─────────────────────────────────────────────────────────────
set -euo pipefail

DEPLOY_DIR="/root/cleanet-uz/deploy"
LOG="/var/log/cleanet-ci-deploy.log"

exec >> "$LOG" 2>&1
echo ""
echo "===== $(date) — CI deploy boshlandi ====="

cd "$DEPLOY_DIR"

echo "→ Zaxira olinmoqda..."
./backup.sh

echo "→ Kod tortilmoqda..."
cd /root/cleanet-uz
git fetch origin
git reset --hard origin/master

echo "→ Qurish va ishga tushirish..."
cd "$DEPLOY_DIR"
docker compose up -d --build
# Caddy sozlamasi konteynerga FAYL bo'lib ulangan: git uni almashtirsa, konteyner
# eski nusxada qoladi va deploy «muvaffaqiyatli» bo'lib tugaydi (2026-12-25).
# Faqat farq bo'lsa qayta yaratiladi — har deploy'da sayt bekorga uzilmasin.
docker compose exec -T web cmp -s - /etc/caddy/Caddyfile < Caddyfile || docker compose up -d --force-recreate --no-deps web

echo "→ Migratsiya va server holatini tekshirish..."
# Log'dan qidirish emas — HAQIQIY HTTP so'rov: Nest ko'p marshrut
# loglagani uchun "Server ishga tushmoqda" qatori tail oynasidan
# chiqib ketishi mumkin (log to'la bo'lsa ham server ishlayotgan bo'ladi).
# 401/404 ham "javob bergani" hisoblanadi — faqat ulanolmaslik xato.
for i in $(seq 1 30); do
  if docker compose exec -T backend curl -s -o /dev/null http://localhost:3000/companies/branding; then
    echo "✔ Backend javob bermoqda"
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "✖ Backend belgilangan vaqtda javob bermadi — loglarni tekshiring"
    docker compose logs backend --tail 80
    exit 1
  fi
  sleep 4
done

docker compose ps
echo "===== $(date) — CI deploy tugadi (muvaffaqiyatli) ====="
