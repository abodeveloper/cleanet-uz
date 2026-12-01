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
master slip through.

**Which folder (2026-12-01):** the branch is read where the command runs — `git -C <dir>`,
the last `cd <dir>` before the commit/push, else the session `cwd`; a `git switch -c x` /
`checkout -b x` earlier in the same command counts as branch `x`. An unknown folder falls
back to `CLAUDE_PROJECT_DIR`. Before, only `CLAUDE_PROJECT_DIR` was checked: with the main
checkout on master, a commit in a `.claude/worktrees/…` feature branch was blocked and the
owner had to commit by hand. Rejected: skipping the check inside `.claude/worktrees/` — a
worktree on master would slip through.

## Consequences
- Codex has no hook (its hook schema is unverified) — protection there is the
  `AGENTS.md` rule plus `approval_policy = "on-request"`.
- Full server-side protection is GitHub branch protection on master («Require a
  pull request before merging», CI required). That is a repository setting the
  owner enables.
