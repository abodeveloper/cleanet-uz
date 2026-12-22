import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as ts from 'typescript';

/**
 * Tranzaksiya ichidagi jurnal yozuvi ham O'SHA tranzaksiyada bo'lishi shart
 * (`log(entry, manager)`). `manager` unutilsa yozuv va xabar alohida commit
 * bo'ladi: amal keyin bekor qilinsa ham «to'lov qabul qilindi» ketib qolardi.
 * 2026-12-23 da to'lovlarda shunday 13 joy topilgan.
 */
const ROOT = join(__dirname, '../../modules');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return e.name.endsWith('.ts') && !e.name.includes('.spec.') ? [path] : [];
  });
}

export function logsOutsideTransaction(name: string, text: string): string[] {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node, inside: boolean): void => {
    let inTx = inside;
    if (
      ts.isArrowFunction(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isFunctionExpression(node)
    ) {
      const takesManager = node.parameters.some(
        (p) => p.name.getText(file) === 'manager' && !p.questionToken,
      );
      if (takesManager) inTx = true;
      else if (ts.isMethodDeclaration(node)) inTx = false;
    }
    if (
      inTx &&
      ts.isCallExpression(node) &&
      node.expression.getText(file) === 'this.activityLogService.log' &&
      node.arguments.length < 2
    ) {
      const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
      found.push(`${name}:${line + 1}`);
    }
    ts.forEachChild(node, (child) => visit(child, inTx));
  };
  visit(file, false);
  return found;
}

describe('jurnal yozuvi — amalning o‘z tranzaksiyasida', () => {
  it('tranzaksiya ichida `manager` siz `log` yo‘q', () => {
    const found = sources(ROOT).flatMap((path) =>
      logsOutsideTransaction(relative(ROOT, path), readFileSync(path, 'utf8')),
    );
    expect(found).toEqual([]);
  });

  it('tekshiruv o‘zi ishlaydi', () => {
    const bad = `class A { f() { return this.ds.transaction(async (manager) => {
      await this.activityLogService.log({ a: 1 });
    }); } }`;
    expect(logsOutsideTransaction('a.ts', bad)).toEqual(['a.ts:2']);
    expect(
      logsOutsideTransaction(
        'a.ts',
        bad.replace('{ a: 1 }', '{ a: 1 }, manager'),
      ),
    ).toEqual([]);
  });
});
