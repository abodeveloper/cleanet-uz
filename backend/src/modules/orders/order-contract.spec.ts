import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = (p: string) => readFileSync(join(__dirname, p), 'utf8');

describe('olib ketishdagi shartnoma', () => {
  const service = src('order-contract.service.ts');

  it('«Mashinaga oldim» shartnoma to‘sig‘idan o‘tadi', () => {
    const intake = src('order-intake.service.ts');
    const body = intake.slice(intake.indexOf('async confirmPickupInVan'));
    const gate = body.indexOf('this.contracts.assertPickupReady(order)');
    expect(gate).toBeGreaterThan(-1);
    expect(gate).toBeLessThan(body.indexOf('order.pickupInVanAt = new Date()'));
  });

  it('sozlamadan keyin ochilgan yoki hali mashinaga olinmagan buyurtmaga', () => {
    expect(service).toMatch(/!order\.pickupInVanAt/);
    expect(service).toMatch(/pickupContractRequiredAt/);
    expect(service).toMatch(/order\.createdAt\.getTime\(\) >= company\.pickupContractRequiredAt/);
  });

  it('rasm /uploads ga emas, bazaga — EXIF (joy) o‘chiriladi', () => {
    expect(service).not.toMatch(/uploads/);
    expect(service).toMatch(/\.rotate\(\)/);
    expect(service).not.toMatch(/withMetadata/);
  });

  it('imzolamadi — sabab majburiy, jurnalga tushadi', () => {
    expect(service).toMatch(/Sababini yozing/);
    expect(service).toMatch(/OrderActivityType\.CONTRACT_SKIPPED/);
    expect(service).toMatch(/OrderActivityType\.CONTRACT_ATTACHED/);
  });

  it('haydovchi faqat o‘z buyurtmasida, sexga topshirguncha', () => {
    expect(service).toMatch(/order\.driverId === user\.userId/);
    expect(service).toMatch(/OrderLifecycleStatus\.IN_TRANSIT/);
  });
});
