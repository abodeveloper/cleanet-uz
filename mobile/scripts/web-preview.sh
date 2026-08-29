#!/usr/bin/env bash
# Mobil ilovaning web eksporti — vizual tekshirish uchun.
# Zustand devtools `import.meta` ishlatadi; web eksporti klassik <script>
# bo'lgani uchun uni almashtirmasak bundle parse bo'lmaydi.
set -e
cd "$(dirname "$0")/.."
npx expo export --platform web --output-dir .expo/web-preview >/dev/null
perl -pi -e 's/import\.meta\.env/globalThis.__NO_VITE_ENV__/g' .expo/web-preview/_expo/static/js/web/*.js
echo "tayyor: .expo/web-preview"
