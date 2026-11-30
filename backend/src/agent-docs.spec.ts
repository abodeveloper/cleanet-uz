import { execFileSync, spawnSync } from 'child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative } from 'path';

/**
 * Agent yo'riqnomasi qaytadan shishib ketmasin (docs/decisions/0001).
 * Root CLAUDE.md 8 210 qatorga yetgan edi: har qaror oxiriga qo'shilardi va
 * har sessiya hammasini yuklardi. Endi AGENTS.md — indeks, matn docs/agents/
 * da kichik fayllarga bo'lingan (≤ 350 qator, header bilan).
 */
const ROOT = join(__dirname, '..', '..');
const DOCS = join(ROOT, 'docs/agents');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const AGENTS = read('AGENTS.md');
const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        if (statSync(p).isDirectory()) return walk(p);
        return p.endsWith('.md') ? [p] : [];
      })
    : [];
const agentDocs = walk(DOCS);
const rel = (p: string) => relative(ROOT, p);

describe("agent yo'riqnomasi", () => {
  it('AGENTS.md — qisqa indeks (≤ 200 qator, Codex chegarasi 32 KiB)', () => {
    expect(AGENTS.split('\n').length).toBeLessThanOrEqual(200);
    expect(statSync(join(ROOT, 'AGENTS.md')).size).toBeLessThanOrEqual(
      32 * 1024,
    );
  });

  it("CLAUDE.md faqat AGENTS.md ga ko'rsatadi", () => {
    expect(read('CLAUDE.md').trim()).toBe('@AGENTS.md');
  });

  it("AGENTS.md hech narsani darhol import qilmaydi (@yo'l)", () => {
    const eager = AGENTS.split('\n').filter((l) => /^\s*@\S/.test(l));
    expect(eager).toEqual([]);
  });

  it("AGENTS.md dagi har bir hujjat yo'li mavjud", () => {
    const paths = [
      ...AGENTS.matchAll(/`([^`\s<>*]+\.md|[a-z0-9-]+\/|docs\/[^`\s<>*]*)`/g),
    ].map((m) => m[1]);
    // Yalang nom (`money.md`, `payroll/`) — avval docs/agents/ da, keyin ildizda.
    const missing = paths.filter((p) => {
      const at = p.startsWith('docs/') ? [p] : [`docs/agents/${p}`, p];
      return !at.some((x) => existsSync(join(ROOT, x)));
    });
    expect(missing).toEqual([]);
  });

  it("docs/agents dagi har fayl ≤ 350 qator va header'li", () => {
    const bad = agentDocs.flatMap((f) => {
      const lines = readFileSync(f, 'utf8').split('\n');
      const head = lines.slice(0, 8).join('\n');
      const errors: string[] = [];
      if (lines.length > 350) errors.push(`${rel(f)}: ${lines.length} qator`);
      for (const key of ['Applies to:', 'Guard specs:', 'Last verified:']) {
        if (!head.includes(key)) errors.push(`${rel(f)}: «${key}» yo'q`);
      }
      return errors;
    });
    expect(bad).toEqual([]);
  });

  it("har hujjat indeksda: AGENTS.md yoki papkasining README.md si (yetim yo'q)", () => {
    const orphans = agentDocs.filter((f) => {
      const inner = relative(DOCS, f); // payroll/incentives.md yoki glossary.md
      const name = inner.split('/').pop() as string;
      if (!inner.includes('/')) return !AGENTS.includes(`\`${name}\``);
      const folder = inner.split('/')[0];
      if (!AGENTS.includes(`\`${folder}/\``)) return true;
      if (name === 'README.md') return false;
      const readme = join(DOCS, folder, 'README.md');
      const index = existsSync(readme) ? readFileSync(readme, 'utf8') : '';
      return !index.includes(name) && !AGENTS.includes(inner);
    });
    expect(orphans.map(rel)).toEqual([]);
  });

  it('hujjatlardagi nisbiy markdown havolalar ochiladi', () => {
    const files = [
      ...agentDocs,
      ...walk(join(ROOT, 'docs/decisions')),
      join(ROOT, 'AGENTS.md'),
      join(ROOT, 'docs/ARCHITECTURE.md'),
    ];
    const broken = files.flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/\]\(([^)#\s]+\.md)(#[^)]*)?\)/g)]
        .map((m) => m[1])
        .filter((link) => !/^https?:/.test(link))
        .filter((link) => !existsSync(join(dirname(f), link)))
        .map((link) => `${rel(f)} → ${link}`),
    );
    expect(broken).toEqual([]);
  });

  it('repodagi har docs/agents/…md havolasi mavjud fayl (kod izohlari ham)', () => {
    const files = execFileSync(
      'git',
      ['-C', ROOT, 'ls-files', '-co', '--exclude-standard'],
      { encoding: 'utf8', maxBuffer: 1 << 27 },
    )
      .split('\n')
      .filter((f) => /\.(ts|tsx|js|mjs|cjs|md|yml|yaml|json|sh|toml)$/.test(f))
      .filter((f) => !/^docs\/(audit|legacy)\//.test(f))
      .filter((f) => !f.includes('package-lock'));
    const missing = new Set<string>();
    for (const f of files) {
      let text: string;
      try {
        text = readFileSync(join(ROOT, f), 'utf8');
      } catch {
        continue;
      }
      for (const m of text.matchAll(/docs\/agents\/[A-Za-z0-9_/.-]+\.md/g)) {
        if (!existsSync(join(ROOT, m[0]))) missing.add(`${f} → ${m[0]}`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('hujjatlardagi kod havolalari kodda bor (scripts/docs-refs.mjs)', () => {
    const run = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts/docs-refs.mjs'), '--json'],
      { encoding: 'utf8' },
    );
    const { unknown, staleBaseline } = JSON.parse(run.stdout) as {
      unknown: { file: string; line: number; token: string }[];
      staleBaseline: string[];
    };
    // Qizil bo'lsa: hujjatni kod bo'yicha tuzating (ataylab tarixiy nom —
    // ~~`nom`~~), baseline'ni faqat qisqartiring.
    expect(unknown.map((m) => `${m.file}:${m.line} ${m.token}`)).toEqual([]);
    expect(staleBaseline).toEqual([]);
  });

  it('path-qoidalar qisqa va paths: bilan', () => {
    const dir = join(ROOT, '.claude/rules');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
      const text = readFileSync(join(dir, f), 'utf8');
      expect({ f, paths: /^---\npaths:\n/.test(text) }).toEqual({
        f,
        paths: true,
      });
      expect(text.split('\n').length).toBeLessThanOrEqual(60);
    }
  });
});
