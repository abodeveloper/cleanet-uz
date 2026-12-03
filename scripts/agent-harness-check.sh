#!/usr/bin/env bash
# Agent harness o'z-o'zini tekshirishi (docs/agents/harness.md).
# Claude sandbox'i TASHQARISIDA — o'z terminalingizda — yurgizing:
#   bash scripts/agent-harness-check.sh                # bepul tekshiruvlar
#   bash scripts/agent-harness-check.sh --with-claude  # + yangi Claude sessiyasi (kichik model chaqiruvi)
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
pass=0
fail=0
ok() { printf '  ✓ %s\n' "$1"; pass=$((pass + 1)); }
bad() { printf '  ✗ %s\n' "$1"; fail=$((fail + 1)); }
want_ok() { if [ "$2" = 0 ]; then ok "$1"; else bad "$1 (exit $2)"; fi; }
want_fail() { if [ "$2" != 0 ]; then ok "$1"; else bad "$1 (o'tib ketdi)"; fi; }
now_ms() { node -e 'console.log(Date.now())'; }

echo "1) Hujjat guardlari"
(cd backend && npx jest src/agent-docs.spec.ts >/dev/null 2>&1)
want_ok "backend/src/agent-docs.spec.ts" $?
node scripts/docs-refs.mjs >/dev/null 2>&1
want_ok "scripts/docs-refs.mjs" $?

echo "2) master hook (.claude/hooks/guard-master.mjs)"
hook() {
  printf '{"tool_input":{"command":"%s"}}' "$1" |
    CLAUDE_PROJECT_DIR="$ROOT" node .claude/hooks/guard-master.mjs >/dev/null 2>&1
  echo $?
}
branch="$(git branch --show-current)"
if [ "$branch" = master ] || [ "$branch" = main ]; then
  want_fail "$branch da commit to'siladi" "$(hook 'git commit -m x')"
else
  want_ok "$branch da commit o'tadi" "$(hook 'git commit -m x')"
fi
want_fail "push origin master to'siladi" "$(hook 'git push origin master')"
want_fail "push HEAD:master to'siladi" "$(hook 'git push origin HEAD:master')"
want_fail "ikkinchi push master'ga to'siladi" "$(hook 'git push origin feat/x; git push origin master')"
want_ok "push'dan keyingi --base master o'tadi" "$(hook 'git push -u origin feat/x && gh pr create --base master')"
want_ok "oddiy buyruq o'tadi" "$(hook 'npm test')"
t0="$(now_ms)"; hook 'git status' >/dev/null; ms=$(($(now_ms) - t0))
if [ "$ms" -lt 3000 ]; then ok "hook kechikishi ~${ms} ms (node ishga tushishi bilan)"; else bad "hook sekin: ${ms} ms"; fi

echo "3) Codex profili (.codex/config.toml — trust'siz, CODEX_HOME orqali)"
ch="$(mktemp -d 2>/dev/null)"
if ! command -v codex >/dev/null 2>&1; then
  echo "  - codex topilmadi, o'tkazildi"
elif [ -z "$ch" ]; then
  # Claude sandbox ichida mktemp yopiq — bu skript o'z terminalingiz uchun.
  bad "vaqtinchalik papka ochilmadi — skriptni sandbox tashqarisida yurgizing"
else
  cp .codex/config.toml "$ch/config.toml"
  cx() { CODEX_HOME="$ch" codex sandbox -- /bin/sh -c "$1" >/dev/null 2>&1; echo $?; }
  # Ijobiy nazorat: sandbox umuman ishlamasa, «o'qilmaydi» tekshiruvlari
  # yolg'on ✓ berardi — shuning uchun ular faqat shu ikkisi o'tsa yuradi.
  r1="$(cx 'cat AGENTS.md')"
  r2="$(cx 'git status --short')"
  want_ok "repo o'qiladi" "$r1"
  want_ok "git ishlaydi" "$r2"
  if [ "$r1" = 0 ] && [ "$r2" = 0 ]; then
    probe="$(mktemp -d "$ROOT/.harness-probe.XXXXXX")" # .gitignore'da
    echo SECRET >"$probe/.env"
    want_fail ".env o'qilmaydi" "$(cx "cat '$probe/.env'")"
    want_fail "home o'qilmaydi" "$(cx 'ls ~')"
    want_fail ".git/hooks ga yozilmaydi" "$(cx 'echo x > .git/hooks/.harness-probe')"
    want_fail "tarmoq yopiq" "$(cx 'curl -sS -m 5 -o /dev/null https://registry.npmjs.org/')"
    rm -rf "$probe" .git/hooks/.harness-probe
  else
    bad "codex sandbox ishlamadi — taqiq tekshiruvlari o'tkazib yuborildi"
  fi
  rm -rf "$ch"
fi

echo "4) Yangi Claude sessiyasi"
if [ "${1:-}" = "--with-claude" ] && command -v claude >/dev/null 2>&1; then
  # Modelning «yuklandimi?» javobiga emas, sessiya JURNALIGA qaraymiz: jurnalda
  # yuklangan fayllar yozib qo'yiladi (instructions / nested_memory). 2026-11-30:
  # model javobi tekshiruvi sarlavhalar o'zbekcha qolib, qoida yuklangan bo'lsa ham ✗ bergan.
  # Jurnal formati Claude Code ichki formati — versiya o'zgarsa, ✗ yo'lni ko'rsatadi.
  proj="$HOME/.claude/projects/$(printf '%s' "$ROOT" | sed 's#[^A-Za-z0-9]#-#g')"
  json="$(claude -p --model haiku --output-format json "Use the Read tool on the first 5 lines of backend/src/modules/ledger/ledger.module.ts, then reply with the single word OK." 2>/dev/null)"
  sid="$(printf '%s' "$json" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).session_id||"")}catch{console.log("")}})')"
  log="$proj/$sid.jsonl"
  if [ -z "$sid" ] || [ ! -f "$log" ]; then
    bad "sessiya jurnali topilmadi (session_id='${sid}'; javob: $(printf '%s' "$json" | tr '\n' ' ' | cut -c1-120))"
  else
    if grep -qF "\"path\":\"$ROOT/AGENTS.md\"" "$log"; then ok "AGENTS.md yuklandi ($sid)"; else bad "AGENTS.md jurnalda yo'q: $log"; fi
    if grep -qF "\"type\":\"nested_memory\",\"path\":\"$ROOT/.claude/rules/money.md\"" "$log"; then
      ok ".claude/rules/money.md ledger faylini o'qiganda yuklandi"
    else
      bad ".claude/rules/money.md jurnalda yo'q: $log"
    fi
  fi
else
  echo "  - o'tkazildi (--with-claude bilan yoqiladi)"
fi

echo
echo "Natija: $pass ✓, $fail ✗"
[ "$fail" = 0 ]
