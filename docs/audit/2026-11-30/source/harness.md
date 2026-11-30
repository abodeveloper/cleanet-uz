# Agent harness — Claude Code va Codex sozlamasi

Applies to: `AGENTS.md`, `CLAUDE.md`, `.claude/**`, `.codex/**`, `.agents/**`
Guard specs: `backend/src/agent-docs.spec.ts`, `scripts/agent-harness-check.sh`
Last verified: 2026-11-30 (Claude Code 2.1.332, codex-cli 0.172.0)

Sozlamani o'zgartirishdan oldin o'qing. «Nega shunday» — `docs/decisions/0001`,
`0002`. Qayta tekshirish (sandbox TASHQARISIDA, o'z terminalingizda):
`bash scripts/agent-harness-check.sh` (`--with-claude` — yangi sessiya, kichik
model chaqiruvi).

Ishonch darajasi — har bandda: belgisiz = 2026-11-30 da amalda sinalgan;
**[hujjat]** = rasmiy hujjat yoki sxemadan, amalda sinalmagan. Quyidagilar hali
SINALMAGAN — `agent-harness-check.sh` (3–4-bo'limlar) birinchi marta o'tganda
belgini olib tashlang: yangi sessiyada `@AGENTS.md` importi; mos fayl
o'qilganda qoida yuklanishi; Codex trust'dan keyin loyiha konfigini o'qishi.

## Yo'riqnoma qanday yuklanadi
- **[hujjat]** Claude: `CLAUDE.md` = `@AGENTS.md` (import). AGENTS.md faqat
  CLAUDE.md bo'lmaganda o'zi o'qiladi — ko'rsatkich shuning uchun kerak.
- Codex: root `AGENTS.md` ni o'zi o'qiydi, chegara 32 KiB. Papkadagi
  `mobile/AGENTS.md` faqat Codex o'sha papkada ishga tushsa yuklanadi —
  root sessiya uni ko'rmaydi. Tekshirish: `codex debug prompt-input`.
- `.claude/rules/*.md` (`paths:`) — **[hujjat]** mos fayl o'qilganda yuklanadi.
  Sinalgani: sessiya O'RTASIDA yaratilgan qoida o'sha sessiyada yuklanmaydi.
  Codex bu qoidalarni umuman yuklamaydi (AGENTS.md jadvali aytadi).

## Claude Code sozlamasi (`.claude/settings.json`)
- Fayl saqlanishi bilan ishlayotgan sessiyaga ham DARHOL ta'sir qiladi
  (sandbox va hook sinalgan).
- `Read(...)` deny qoidalari sandbox'ning `denyRead` ro'yxatiga ham tushadi:
  `Read(**/.env)` dan keyin `.env` ni HECH bir sandboxed jarayon o'qiy olmaydi —
  ilovaning o'zi ham. Shuning uchun `npm run start:dev` va `npm run test:int`
  sandbox ichida `.env` siz qoladi — ularni o'z terminalingizda yurgizing.
- `allowUnsandboxedCommands: false` bo'lsa sandbox'dan chiqish yo'li yo'q.
- Scratchpad va xotira papkasi repo tashqarisida bo'lsa ham o'qiladi.
- Permission so'rovlari: `allow` ro'yxati bo'sh. O'qish buyruqlarini qo'shish —
  egasining qarori (`/fewer-permission-prompts` skill jurnaldan o'zi topadi).

Sandbox ichida SINALGAN cheklovlar (macOS Seatbelt, chap ustunlar). O'ng ustundagi
kalitlar — **[hujjat]**: sxemadan, ularning ta'siri sinalmagan. Qaror —
egasiniki, agent o'zi ochmaydi:

```text
localhost'ga ulanish (Postgres 5433)   EPERM        sandbox.network.allowLocalBinding (outbound ham ochishi sinalmagan)
port ochish (dev server Bash'da)        EPERM        sandbox.network.allowLocalBinding — yoki preview_start
docker socket                           EPERM        sandbox.network.allowUnixSockets
~/.npm ga yozish → npm ci               EPERM        sandbox.filesystem (allowWrite)
git remote (push/fetch) — login         yiqiladi     o'z terminalingizda
ro'yxatda yo'q domen                    OCHIQ        sandbox.network.strictAllowlist: true (v2.1.219+, hujjatsiz)
home o'qish taqiqlanganda ~/.nvm        yopiq        → Homebrew node ishlaydi, Node 22 emas
```

## master himoyasi
`.claude/hooks/guard-master.mjs` — PreToolUse(Bash), buyruq MATNI bo'yicha
(~50 ms). Bo'shliqlari ADR `0002` da. Server tomoni himoyasi — GitHub
branch protection (egasi yoqadi).

## Codex sozlamasi (`.codex/config.toml`)
- **[hujjat]** Faqat TRUSTED loyihada o'qiladi. Faylning o'zini trust'siz sinash (sinalgan):
  vaqtinchalik papkaga `config.toml` ni ko'chirib, `CODEX_HOME=<papka> codex
  sandbox -- <buyruq>` — skript shunday qiladi.
- **[hujjat]** `approval_policy`: `on-request` yoki `never` (qolganlari eskirgan).
- Profil: `default_permissions = "<nom>"` + `[permissions.<nom>.filesystem]`.
  Kalit faqat absolyut yo'l, `~/...` yoki `:token`. Ko'rilgan tokenlar:
  `:root`, `:minimal`, `:tmpdir`, `:slash_tmp`, `:cwd`, `:workspace_roots`
  (jadval qiymati — ichida nisbiy glob: `"."`, `"**/.env"`).
- `:workspace_roots` ga `"." = "write"` `.git` ni OCHMAYDI — commit uchun
  `".git" = "write"` alohida.
- `":root" = "deny"` asboblarni ham yopadi; kerak bo'ldi: `/System` (node
  OpenSSL), `/Library/Developer/CommandLineTools` (`/usr/bin/git` → xcrun),
  `/opt/homebrew`, `~/.nvm`, `~/.gitconfig`, `~/.config/git`, `~/.npm` (yozish).
- Tarmoq sandbox'da yopiq; kerak bo'lsa Codex ruxsat so'raydi (on-request).
- Codex hook'lari (loyihadagi hooks.json) ishlatilmaydi — sxemasi sinalmagan.

## Hujjat guardlari
- `backend/src/agent-docs.spec.ts`: AGENTS.md ≤ 200 qator va ≤ 32 KiB, CLAUDE.md
  faqat ko'rsatkich, indeksdagi yo'llar mavjud, `docs/agents` da yetim hujjat yo'q,
  path-qoida ≤ 60 qator.
- `scripts/docs-refs.mjs`: hujjatdagi `kod` havolalari kodda bor. Ataylab
  tarixiy nom — ~~`nom`~~; tuzatilmagan eskilari — `scripts/docs-refs.baseline.txt`
  (faqat qisqaradi). Sozlama kalitlari kabi koddan tashqari nomlarni oddiy
  matn yoki kod blokida yozing — backtick ichida kod nomi kutiladi.
