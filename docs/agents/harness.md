# Agent harness — Claude Code and Codex setup

Applies to: `AGENTS.md`, `CLAUDE.md`, `.claude/**`, `.codex/**`, `.agents/**`
Guard specs: `backend/src/agent-docs.spec.ts`, `scripts/agent-harness-check.sh`
Last verified: 2026-11-30 (Claude Code 2.1.332, codex-cli 0.172.0)

Read before changing the harness. The «Nega shunday» ("why") — `docs/decisions/0001`, `0002`.
Re-check OUTSIDE the sandbox, in your own terminal:
`bash scripts/agent-harness-check.sh` (`--with-claude` adds a fresh-session check,
one small model call).

Confidence per item: unmarked = tested on 2026-11-30; **[docs]** = from official
docs or the schema, not tested. Still UNTESTED: Codex reading the project config
after trust.

## How instructions load
- Claude: `CLAUDE.md` = `@AGENTS.md` (import) — seen working after a session
  restart. **[docs]** `AGENTS.md` alone is read only when there is no `CLAUDE.md`,
  hence the pointer.
- Codex: reads the root `AGENTS.md` itself, cap 32 KiB. A folder file such as
  `mobile/AGENTS.md` loads only when Codex starts inside that folder — a root
  session does not see it. Check: `codex debug prompt-input`.
- `.claude/rules/*.md` (`paths:`) — load in a FRESH session when a matching file
  is read (tested: `claude -p` reading a ledger file got `.claude/rules/money.md`).
  A rule created MID-session does not load in that session. Codex never loads these
  rules (the `AGENTS.md` table says so).
- Checking what loaded: do not ask the model, read the session transcript
  (`~/.claude/projects/<repo path, non-alphanumerics → ->/<session_id>.jsonl`).
  An `instructions` attachment lists `CLAUDE.md` and `AGENTS.md`, and a
  `nested_memory` attachment is written for each rule. Section 4 of the check script
  does exactly this. A model's self-report is unreliable: on 2026-11-30 it said
  "RULE_MISSING" when the rule was loaded, because the prompt used an old heading.

## Claude Code settings (`.claude/settings.json`)
- **Sandbox OFF (owner's decision, 2026-11-30):** `sandbox.enabled: false`. The agent
  starts and stops the local Postgres itself (`docker --context kiri compose up -d
  postgres` / `… stop postgres`, port 5433) and runs `npm run test:int`, which the rules
  require for cash, payroll and migrations. Rejected: opening only localhost
  (sandbox.network.allowLocalBinding) or the Kiri socket (sandbox.network.allowUnixSockets) — the owner wanted no
  sandbox at all. With it off, the `denyRead`/`denyWrite` lists and the network allow
  list below do NOT apply; the master hook and permission prompts still do. The notes
  below describe the sandbox for when it is turned back on.
- **Synced plugins off in this repo (2026-12-03):** `enabledPlugins` turns off the
  claude.ai-synced plugins that do no Cleanet code work (shop/business, marketing, posting,
  scraping, mobile/Expo, duplicate design and file tools). Every loaded plugin puts its
  skill list and MCP tool names into each turn's context. They stay on in other folders —
  run marketing or posting work from a separate folder. The same keys in
  `settings.local.json` were NOT honoured by the desktop app (CLI `claude plugin list`
  showed them disabled, the Code tab still loaded them); the committed file is the
  documented "every environment" place. Rejected: `syncClaudeAiPlugins: false` — it
  would remove the plugins from every project on the machine.
- **Screen check skill (owner, 2026-12-20):** `.claude/skills/ui-check/SKILL.md` +
  `scripts/ui-check.mjs`. It runs only when a screen changes, and measuring is done by the
  script, so it costs little in other work. Playwright is taken from the npx cache, not
  added as a dependency. Rejected: a catalog design-review plugin or the generic design
  skills — they know neither the roles nor the owner's decisions.
- Saving the file takes effect IMMEDIATELY in the running session (sandbox and hook
  tested).
- `Read(...)` deny rules are also projected into the sandbox's denyRead list: after
  `Read(**/.env)` NO sandboxed process can read `.env` — the app included. So
  `npm run start:dev` and `npm run test:int` run without `.env` inside the sandbox —
  run them in your own terminal.
- With `allowUnsandboxedCommands: false` there is no way out of the sandbox.
- The scratchpad and the memory folder stay readable even though they are outside
  the repo.
- Permission prompts: the allow list is empty on purpose. Adding read-only commands
  is the owner's decision (`/fewer-permission-prompts` finds them in the transcript).

Limits tested inside the sandbox (macOS Seatbelt, left columns). The keys on the
right are **[docs]** — from the schema, their effect untested. The decision is the
owner's; an agent never opens them itself:

```text
connect to localhost (Postgres 5433)    EPERM       sandbox.network.allowLocalBinding (outbound not tested)
listen on a port (dev server in Bash)   EPERM       sandbox.network.allowLocalBinding — or preview_start
docker socket                           EPERM       sandbox.network.allowUnixSockets
write to ~/.npm → npm ci                EPERM       sandbox.filesystem (allowWrite)
git remote (push/fetch) — login         fails       your own terminal
domain not on the allow list            REACHABLE   sandbox.network.strictAllowlist: true (v2.1.219+, undocumented)
home read-denied → ~/.nvm               blocked     → Homebrew node runs, not Node 22
jest watchman (~/.local/state)          EPERM       fixed 2026-11-30: backend jest `"watchman": false`
```

`"watchman": false` (backend `package.json` → `jest`): with watchman on, `npm test` and
`npm run build` (its `prebuild` runs jest) crash inside the sandbox. Watchman only speeds up
`--watch`; plain runs do not need it. Rejected: `--no-watchman` in every command (agents forget it,
and `prebuild` cannot take it).

## master protection
`.claude/hooks/guard-master.mjs` — PreToolUse(Bash), by command TEXT (~50 ms); the branch is read in
the folder the command runs in (`cd`, `git -C`, session `cwd`), so worktree branches commit normally.
Its gaps are listed in ADR `0002`. Server-side protection — GitHub branch
protection (the owner enables it).
- **Push target = that push's own arguments (2026-12-03):** only the text from `git push` to the
  next `&&`/`||`/`;`/`|`/`&`/newline is checked for `master`/`main`, for every push in the command.
  Before, all text after `push` counted, so `… && gh pr create --base master` was blocked.
  Rejected: a full shell parser (quotes, subshells) — a heavy dependency for a ~50 ms hook;
  a separator inside a quoted push argument is a known gap. Cases: `scripts/agent-harness-check.sh`.
- **The agent merges its own PRs (owner's decision, 2026-12-01):** after CI is green and the
  local checks passed — `gh pr merge <n> --merge --delete-branch`. GitHub's native auto-merge is
  NOT available: the repo is private on the free plan, so there is no branch protection and no
  required checks (`allow_auto_merge` is off; the protection API answers 403). Rejected: enabling
  native auto-merge without required checks — GitHub would merge before CI finishes, and a merge to
  master is a production deploy. If the owner moves to GitHub Pro, required checks + native auto-merge
  replace this.

## Codex settings (`.codex/config.toml`)
- **[docs]** Read only for a TRUSTED project. Test the file itself without trust
  (tested): copy `config.toml` into a temp folder, then `CODEX_HOME=<folder> codex
  sandbox -- <command>` — the check script does this.
- **[docs]** approval_policy: on-request or never (the others are deprecated).
- Profile: `default_permissions = "<name>"` plus `[permissions.<name>.filesystem]`; in the source these read `default_permissions = "<nom>"` and `[permissions.<nom>.filesystem]`.
  Keys must be absolute paths, `~/...` or a `:token`. Tokens seen: `:root`,
  `:minimal`, `:tmpdir`, `:slash_tmp`, `:cwd`, `:workspace_roots` (a table value with
  relative globs inside: `"."`, `"**/.env"`).
- `"." = "write"` under `:workspace_roots` does NOT open `.git` — commits need a
  separate `".git" = "write"`.
- `":root" = "deny"` also blocks the toolchain; needed: `/System` (node OpenSSL),
  `/Library/Developer/CommandLineTools` (`/usr/bin/git` → xcrun), `/opt/homebrew`,
  `~/.nvm`, `~/.gitconfig`, `~/.config/git`, `~/.npm` (write).
- Network is closed in the sandbox; Codex asks when it needs it (on-request).
- Codex hooks (a project hooks.json) are not used — their schema is untested.

## Doc guards
- `backend/src/agent-docs.spec.ts`: `AGENTS.md` ≤ 200 lines and ≤ 32 KiB, `CLAUDE.md`
  only the pointer, every file under `docs/agents/` ≤ 350 lines with the header,
  indexed from `AGENTS.md` or its folder `README.md`, every `docs/agents/…md` path
  cited anywhere in the repo exists, path rules ≤ 60 lines.
- `scripts/docs-refs.mjs`: every backticked code name in the docs exists in the code.
  A deliberately historical name — ~~`name`~~; not-yet-fixed old names —
  `scripts/docs-refs.baseline.txt` (it only shrinks). Write non-code names (settings
  keys and the like) as plain text or in a code block — backticks mean a code name.
