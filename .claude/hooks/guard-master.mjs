#!/usr/bin/env node
// PreToolUse(Bash): master/main'ga commit va push YO'Q — feature branch + PR.
// Sabab: master'ga push = production deploy (CI `deploy` job, AGENTS.md).
// Exit 2 — buyruq bajarilmaydi, stderr agentga sabab bo'lib ko'rinadi.
//
// Branch buyruq ISHLAYDIGAN papkadan olinadi (2026-12-01): `git -C <dir>`,
// buyruqdagi oxirgi `cd <dir>` yoki sessiyaning joriy papkasi (`cwd`).
// Ilgari doim `CLAUDE_PROJECT_DIR` tekshirilardi — asosiy papka master'da
// tursa, `.claude/worktrees/…` dagi feature branch commit'i ham to'silardi.
// Papkani aniqlab bo'lmasa — eskicha, asosiy papka (qattiqroq tomon).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, resolve } from 'node:path';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;
let cmd = '';
let cwd = '';
try {
  const input = JSON.parse(raw);
  cmd = input?.tool_input?.command ?? '';
  cwd = typeof input?.cwd === 'string' ? input.cwd : '';
} catch {
  process.exit(0);
}

const GIT = String.raw`\bgit\s+(?:-C\s+\S+\s+)?`;
const commitRe = new RegExp(`${GIT}commit\\b`);
const pushRe = new RegExp(`${GIT}push\\b`);
const commits = commitRe.test(cmd);
const pushes = pushRe.test(cmd);
if (!commits && !pushes) process.exit(0);

const PROTECTED = new Set(['master', 'main']);
const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const base = cwd || projectDir;

const unquote = (s) => s.replace(/^(['"])(.*)\1$/, '$2');
const toAbs = (p) => {
  const v = unquote(p).replace(/^~(?=\/|$)/, homedir());
  return isAbsolute(v) ? v : resolve(base, v);
};

// Birinchi commit/push gacha bo'lgan qism — undan keyingi `cd` hisobga olinmaydi.
const firstGit = Math.min(...[commitRe, pushRe].map((r) => cmd.search(r)).filter((i) => i >= 0));
const before = cmd.slice(0, firstGit);
const gitDash = cmd.slice(firstGit).match(/^git\s+-C\s+(\S+)/);
const cds = [...before.matchAll(/(?:^|[;&|(]\s*)cd\s+((?:'[^']*'|"[^"]*"|\S)+)/g)];
let dir = gitDash ? toAbs(gitDash[1]) : cds.length ? toAbs(cds.at(-1)[1]) : base;
if (!existsSync(dir)) dir = projectDir;

let branch = '';
try {
  branch = execFileSync('git', ['-C', dir, 'branch', '--show-current'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
} catch {
  process.exit(0);
}
// `git switch -c x && git commit` — commit yangi branch'da bo'ladi.
const created = before.match(/\bgit\s+(?:switch\s+-[cC]|checkout\s+-[bB])\s+(\S+)/g);
if (created) branch = created.at(-1).split(/\s+/).at(-1);

// Har bir `git push` ning FAQAT o'z argumentlari — keyingi `&&`, `||`, `;`, `|`, `&` yoki
// yangi qatorgacha. 2026-12-03 gacha `push` dan keyingi butun matn o'qilardi va
// `git push -u origin feat/x && gh pr create --base master` dagi «master» so'zi to'sardi.
// Buyruqdagi har bir push tekshiriladi: `git push origin x; git push origin master` to'siladi.
const pushArgList = [...cmd.matchAll(new RegExp(`${GIT}push\\b([^;&|\\n]*)`, 'g'))].map((m) => m[1]);
const pushTargetsProtected = pushArgList.some((a) => /(?:^|[\s:])(?:master|main)\b/.test(a));

if (PROTECTED.has(branch) || pushTargetsProtected) {
  console.error(
    `${branch} branch'ida commit/push qilinmaydi: master'ga push = production deploy. ` +
      `Avval branch oching (git switch -c <tur>/<nom>), commit qiling, push va PR — ` +
      `CI yashil va lokal tekshiruvlar o'tgach agent PR'ni o'zi merge qiladi (gh pr merge).`,
  );
  process.exit(2);
}
