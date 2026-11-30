# 0002 — No direct commits to master: branch + PR

- Date: 2026-11-30
- Status: accepted
- Decided by: project owner (harness review)

## Context
History had commits straight to master. The CI `deploy` job runs
`deploy/ci-deploy.sh` on the server on every push to master — one hasty push
ships half-done code to production.

## Decision
- Work happens on a `<type>/<name>` branch (`feat/…`, `fix/…`); commit style
  `feat(scope): …`.
- Push and PR only with the owner's approval; the owner merges after CI is green.
- In Claude Code, `.claude/hooks/guard-master.mjs` blocks commits on master/main
  and pushes to master/main (PreToolUse, ~50 ms).

## Rejected alternatives
- **Prose only** — an agent in a hurry skips prose; the hook blocks deterministically.
- **Ban `git push` entirely** — a feature-branch push does not deploy and is needed
  for the PR; an `ask` permission rule is enough.

## Hook limits (tested 2026-11-30)
The hook inspects the command TEXT, so it is not complete protection:
`git -c k=v commit`, a `refs/heads/master` refspec, and `merge` / `cherry-pick` on
master slip through; `git switch -c x && git commit` in one command is wrongly
blocked (send them separately).

## Consequences
- Codex has no hook (its hook schema is unverified) — protection there is the
  `AGENTS.md` rule plus `approval_policy = "on-request"`.
- Full server-side protection is GitHub branch protection on master («Require a
  pull request before merging», CI required). That is a repository setting the
  owner enables.
