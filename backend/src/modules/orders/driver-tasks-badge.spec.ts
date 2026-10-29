import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Haydovchi menyusidagi «Mening vazifalarim» soni — OCHIQ tablar yig'indisi.
 * Ilgari alohida so'rov olib kelish/yetkazish usulini tekshirmasdi va
 * «mijozning o'zi olib keladi / olib ketadi» buyurtmalarini ham sanardi
 * (belgida 19, tablarda 17). Son va tablar bitta filtrdan bo'lsin.
 */
describe('haydovchi menyu belgisi = ochiq tablar', () => {
  const src = readFileSync(join(__dirname, 'order-query.service.ts'), 'utf8');
  it('olib kelish va yetkazish soni tab sonlaridan yig‘iladi', () => {
    expect(src).toContain(
      'pickupTasks: pickupPool + pickupAssigned + pickupEnRoute + pickupInVan',
    );
    expect(src).toMatch(
      /deliveryTasks:\s*deliveryPool \+ deliveryAssigned \+ deliveryInVan \+ deliveryEnRoute/,
    );
  });

  it('faol manzil — to‘siq va haydovchi ekrani BITTA so‘rovdan', () => {
    const support = readFileSync(join(__dirname, 'order-support.service.ts'), 'utf8');
    const guard = support.slice(
      support.indexOf('async assertNoOtherActiveStop('),
      support.indexOf('async findUserSummary('),
    );
    // To'siq barcha faol manzillarni oladi (bir joydagi ikki ish o'tsin) —
    // so'rov baribir BITTA: `findActiveStopRow` shu funksiyaning birinchisi.
    expect(guard).toContain('findActiveStopRows(');
    const query = readFileSync(join(__dirname, 'active-stop.query.ts'), 'utf8');
    expect(query).toMatch(/findActiveStopRow\([\s\S]*?return \(await findActiveStopRows\(/);
    expect(src).toContain('this.support.findActiveStop(');
    expect(src).toContain('activeStop,');
  });
});
