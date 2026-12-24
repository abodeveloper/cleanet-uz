import { describe, expect, it } from 'vitest';
import { smsNameOk } from './sms-name';

describe('smsNameOk', () => {
  it('lotin nom va bo‘sh qiymat yaraydi', () => {
    for (const name of ['Chisto Cleaning', "Toza Gilam 24", 'Oq‘qush', 'A&B', '']) expect(smsNameOk(name)).toBe(true);
  });

  it('kirill, bitta belgi, belgidan boshlangan va uzun nom yaramaydi', () => {
    for (const name of ['Тоза гилам', 'A', '-Toza', 'A'.repeat(25)]) expect(smsNameOk(name)).toBe(false);
  });
});
