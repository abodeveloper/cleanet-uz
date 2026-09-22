#!/bin/sh
# Konteyner har ishga tushganda: avval migratsiyalar, keyin server.
# `synchronize: false` bo'lgani uchun sxema FAQAT shu yerda o'zgaradi.
set -e

echo "→ Migratsiyalar bajarilmoqda..."
# -t each: har migratsiya O'Z tranzaksiyasida. Standart rejimda (bitta
# umumiy tranzaksiya) `ALTER TYPE ... ADD VALUE` bilan o'sha qiymatni
# keyingi migratsiyada ishlatish "must be committed before they can be
# used" xatosi bilan yiqiladi — Postgres yangi enum qiymatini shu
# tranzaksiya commit bo'lmaguncha ishlatishga yo'l qo'ymaydi.
node node_modules/typeorm/cli.js migration:run -d dist/src/data-source.js -t each

echo "→ Server ishga tushmoqda (port ${PORT:-3000})..."
exec node dist/src/main.js
