#!/bin/sh
# Konteyner har ishga tushganda: avval migratsiyalar, keyin server.
# `synchronize: false` bo'lgani uchun sxema FAQAT shu yerda o'zgaradi.
set -e

echo "→ Migratsiyalar bajarilmoqda..."
node node_modules/typeorm/cli.js migration:run -d dist/src/data-source.js

echo "→ Server ishga tushmoqda (port ${PORT:-3000})..."
exec node dist/src/main.js
