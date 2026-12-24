import { describe, expect, it } from 'vitest';
import { alertHref, alertText, type AssistantAlert } from './alerts';

const t = (key: string, p?: Record<string, string | number>) =>
  `${key.split('.').pop()}${p ? ` ${JSON.stringify(p)}` : ''}`;
const reminder = (patch: object = {}): AssistantAlert => ({
  kind: 'reminder',
  id: 'r',
  text: 'Kassani tekshir',
  dueAt: '2026-12-25T04:00:00Z',
  orderId: null,
  orderNumber: null,
  requestId: null,
  ...patch,
});

describe('eslatma qatori', () => {
  it('nimaga tegishli ekani aytiladi va o‘sha joy ochiladi', () => {
    expect(alertText(reminder(), t, () => 'Ertaga')).toEqual({
      title: 'Kassani tekshir',
      detail: 'Ertaga',
    });
    expect(alertHref(reminder())).toBeNull();

    const order = reminder({ orderId: 'o1', orderNumber: 12 });
    expect(alertText(order, t, () => 'Ertaga').detail).toBe('reminderOrder {"when":"Ertaga","n":12}');
    expect(alertHref(order)).toBe('/orders/o1');

    const request = reminder({ requestId: 'q1' });
    expect(alertText(request, t, () => 'Ertaga').detail).toBe('reminderRequest {"when":"Ertaga"}');
    expect(alertHref(request)).toBe('/order-requests?id=q1');
  });

  it('takror va kim qo‘ygani aytiladi', () => {
    const say = (patch: object) => alertText(reminder(patch), t, () => 'Ertaga').detail;
    expect(say({ repeat: 'daily' })).toBe('repeatNext {"repeat":"daily","when":"Ertaga"}');
    expect(say({ forName: 'Umid' })).toBe('Ertaga, forWho {"name":"Umid"}');
    expect(say({ fromName: 'Dilnoza' })).toBe('Ertaga, fromWho {"name":"Dilnoza"}');
  });

  it('bosqichga yetganda xabar', () => {
    const watch: AssistantAlert = {
      kind: 'order_watch',
      id: 'w',
      orderId: 'o',
      orderNumber: 9,
      watchKind: 'reaches',
      target: 'packaged',
      dueAt: '2027-01-25T04:00:00Z',
    };
    expect(alertText(watch, t, () => 'x').title).toBe('packaged {"n":9}');
  });
});
