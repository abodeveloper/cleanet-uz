---
name: ui-check
description: Review a Cleanet staff screen for defects before the owner sees it. Use after changing how a page in `frontend/src` looks or behaves, or when asked to check screens or a role's pages.
---

# Screen check

The owner kept finding what our own screenshots already showed: a cut search hint, a
filter nobody needs. This check finds it first. Scope = the pages the change touched, for
the roles that use them; every page of a role only when the owner asks, or after a change
to the shared layout or a shared component.

## 1. Measure

Needs a running frontend. `--base` is that dev server's address.

```
node scripts/ui-check.mjs driver /tasks /my-work --base=http://localhost:5176
```

The header of `scripts/ui-check.mjs` lists the options; no page arguments = the role's
whole menu. Run it at 360 px, and again with `--width=1280` when an office role uses the
page. Open what is hidden: `'/tasks::Filtrlar'` presses a button first. It really presses,
so name only buttons that open something, never one that saves.

Done when every line is either fixed or written down with the reason it stays.

## 2. Look as the worker

Open `hammasi.png` once (one sheet, not one picture per page). On work screens use
`--full`. Answer each question for each page, naming the element that fails:

- **First screen.** Is the main action of this role visible without scrolling? What stands
  above it, and does that deserve the place?
- **Does it earn its place?** For each button, filter, tab row and badge: what does the
  worker do with it here? Is the same fact already in the row, the tabs or the header?
- **Space.** Does the search or the main content take the free width? Any empty gap, or a
  block squeezed next to one?
- **Noise.** Two tab rows with two active colours? A warning on work that is already done?
- **Hand.** Standing, one thumb, wet hands: which step needs precision or typing?
- **Empty, long, late.** No data, a long name, an overdue order: still readable?

An empty screen proves only its empty state: say it was not tested.

Done when every page in scope has an answer to all six.

## 3. Fix or ask

- Fix now: cut text, sideways scroll, small targets, server errors, raw translation keys.
- Ask the owner: removing, moving or merging anything on the page. Give one line per item
  with what you recommend.

Check the owner's earlier decisions in `docs/agents/ui/components.md` and `docs/agents/ui/phone.md` before proposing;
several "obvious" ideas are already rejected there. Rerun step 1 on the changed pages.

## Keep it learning

When the owner names a defect this check missed: if it can be measured, add a detector to
`scripts/ui-check.mjs` and a sample to its `--selftest`; if it is judgement, sharpen a
question in step 2. Put the decision itself in the domain doc.
