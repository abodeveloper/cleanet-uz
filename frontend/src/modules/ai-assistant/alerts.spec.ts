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
});
