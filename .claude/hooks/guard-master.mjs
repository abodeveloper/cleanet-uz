#!/usr/bin/env node
// PreToolUse(Bash): master/main'ga commit va push YO'Q — feature branch + PR.
// Sabab: master'ga push = production deploy (CI `deploy` job, AGENTS.md).
// Exit 2 — buyruq bajarilmaydi, stderr agentga sabab bo'lib ko'rinadi.
import { execFileSync } from 'node:child_process';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;
let cmd = '';
try {
  cmd = JSON.parse(raw)?.tool_input?.command ?? '';
} catch {
  process.exit(0);
}

const GIT = String.raw`\bgit\s+(?:-C\s+\S+\s+)?`;
const commits = new RegExp(`${GIT}commit\\b`).test(cmd);
const pushes = new RegExp(`${GIT}push\\b`).test(cmd);
if (!commits && !pushes) process.exit(0);

const PROTECTED = new Set(['master', 'main']);
let branch = '';
try {
  branch = execFileSync('git', ['-C', process.env.CLAUDE_PROJECT_DIR || process.cwd(), 'branch', '--show-current'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
} catch {
  process.exit(0);
}

const pushArgs = pushes ? (cmd.split(/\bpush\b/)[1] ?? '') : '';
const pushTargetsProtected = /(?:^|[\s:])(?:master|main)\b/.test(pushArgs);

if (PROTECTED.has(branch) || pushTargetsProtected) {
  console.error(
    `${branch} branch'ida commit/push qilinmaydi: master'ga push = production deploy. ` +
      `Avval branch oching (git switch -c <tur>/<nom>), commit qiling, push va PR — ` +
      `CI yashil va lokal tekshiruvlar o'tgach agent PR'ni o'zi merge qiladi (gh pr merge).`,
  );
  process.exit(2);
}
