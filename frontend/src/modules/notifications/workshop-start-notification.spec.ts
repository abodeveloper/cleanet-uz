import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useRenderNotification } from './lib/render-notification';
import type { AppNotification } from './types/notification.types';

function render(data: Record<string, unknown>) {
  let out = { title: '', body: '' };
  function Probe() {
    const r = useRenderNotification()({ type: 'x', title: 'eski', body: 'eski', data } as unknown as AppNotification);
    out = { title: r.title, body: String(r.body ?? '') };
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  return out;
}
const late = { item: 'Gilam 9-1', scheduledAt: '2026-12-23T13:00:00.000Z' };

/** «Nimadan boshlash» xabarlari ekranda server yuborgan qiymatlar bilan to'liq chiqadi. */
describe('tsex eslatmalari ekranda', () => {
  it.each([
    [{ msg: 'workshop_start_today', count: 5, today: 5, item: 'gilam 9-1' }, 'Bugun 5 ta buyumni', ['Birinchisi: gilam 9-1.']],
    [{ msg: 'workshop_start_today_line', count: 5, line: 'Rotor', urgent: 1, today: 4, item: 'gilam 9-1' }, 'Rotorda bugun 5 ta', ['Shoshilinch: 1 ta']],
    [{ msg: 'workshop_start_late', ...late, dryingMinutes: 1440, time: '17:00' }, 'Gilam 9-1 hali boshlanmagan', ['24 soat quriydi', '17:00 gacha']],
    [{ msg: 'workshop_start_late_day', ...late, dryingMinutes: 90 }, 'Gilam 9-1 hali boshlanmagan', ['1 soat 30 daqiqa quriydi', 'Bugun boshlanmasa']],
    [{ msg: 'workshop_start_late_many', item: 'gilam 9-1', count: 9, names: 'gilam 9-2', more: 7, time: '17:00' }, '9 ta buyum', ['17:00 gacha', '7 ta']],
    [{ msg: 'workshop_start_late_many_day', item: 'gilam 9-1', count: 2, names: 'gilam 9-2' }, '2 ta buyum', ['Qolganlari: gilam 9-2']],
  ])('%o', (data, title, parts) => {
    const out = render(data);
    expect(out.title).toContain(title);
    for (const part of parts) expect(out.body).toContain(part);
    expect(out.title + out.body).not.toMatch(/\{\{|notif\.|eski/);
  });

  it('yuborilmagan qiymat qatori chiqmaydi', () => {
    const { body } = render({ msg: 'workshop_start_today', count: 5, today: 5, item: 'gilam 9-1' });
    expect(body).not.toContain('Shoshilinch');
  });
});
