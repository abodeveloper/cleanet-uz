import { describe, expect, it } from 'vitest';
import type { ServiceTemplate } from '../types/service.types';
import { groupTemplates, toggleCategory } from './template-categories';

const tpl = (key: string, category: string, scope = 'workshop') =>
  ({ key, category, itemName: 'Gilam', itemKind: 'carpet', unitType: 'sq_meter', scope }) as ServiceTemplate;

describe('Tayyor kategoriyalar', () => {
  it('turlar yig‘iladi; sexdagi va joyidagi «Gilam» alohida', () => {
    const groups = groupTemplates([tpl('c.a', 'c'), tpl('c.b', 'c'), tpl('s.v', 's', 'on_site')]);
    expect(groups.map((g) => [g.key, g.types.length, g.onSite])).toEqual([['c', 2, false], ['s', 1, true]]);
  });

  it('kategoriya bosilsa hammasi, yana bosilsa — hech biri; boshqalari tegilmaydi', () => {
    const [c] = groupTemplates([tpl('c.a', 'c'), tpl('c.b', 'c')]);
    expect(toggleCategory(['x', 'c.a'], c)).toEqual(['x', 'c.a', 'c.b']);
    expect(toggleCategory(['x', 'c.a', 'c.b'], c)).toEqual(['x']);
  });
});
