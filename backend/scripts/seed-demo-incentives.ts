/**
 * Development: rag'bat qoidalari uchun demo NATIJALAR — «Kunlik
 * natijalar» ro'yxati bo'sh turmasin.
 *
 * Ishlatish: npm run db:seed-incentives
 *
 * Bazadagi haqiqiy ish yozuvlari (yuvish, qadoqlash, haydovchi
 * buyurtmalari) ustida ishlaydi — yangi ish YARATMAYDI. Demo korxonaning
 * to'rtta qoidasini:
 *  1. o'tmishdan boshlangan qiladi (kunlik — 2 hafta, haftalik — 4 hafta,
 *     oylik — o'tgan oy boshidan);
 *  2. pog'onalarni demo ma'lumot hajmiga moslaydi — ba'zi davrda reja
 *     bajarilgan, ba'zisida yo'q, kimdir minimumga yetmagan;
 *  3. o'tgan davrlarni HAQIQIY hisoblash yo'li bilan hisoblaydi
 *     (`IncentivesService.evaluatePeriod`): natija, mukofot hisobga
 *     yoziladi — scheduler qilgani bilan bir xil.
 * O'tgan kunlar uchun bildirishnomalar o'chiriladi (bir yo'la o'nlab
 * «kecha rag'bat oldingiz» xabari shovqin bo'lardi).
 *
 * Qoida allaqachon hisoblangan bo'lsa — tegilmaydi (qayta ishga tushirish
 * xavfsiz).
 */
import { NestFactory } from '@nestjs/core';
import { DataSource, IsNull } from 'typeorm';
import { AppModule } from '../src/app.module';
import { IncentivesService } from '../src/modules/incentives/incentives.service';
import {
  incentivePeriodRange,
  nextPeriodStart,
  shiftDayKey,
} from '../src/modules/incentives/incentive-math';
import { IncentiveRule } from '../src/entities/incentive-rule.entity';
import { IncentiveRuleVersion } from '../src/entities/incentive-rule-version.entity';
import { IncentiveDay } from '../src/entities/incentive-day.entity';
import { businessDateKey } from '../src/common/utils/business-time.util';

const COMPANY = 'Demo Gilam Yuvish';

interface DemoPlan {
  name: string;
  start: string;
  tiers: { threshold: number; reward: number }[];
  minMeasure: number;
}

/** Demo hajmi: sex kuniga ~38–48 m², qadoqlovchi 30–46 m², haydovchi haftada 3–11. */
const PLANS: DemoPlan[] = [
  {
    name: 'Kunlik yuvish rejasi',
    start: '2026-09-13',
    tiers: [
      { threshold: 42, reward: 200 },
      { threshold: 46, reward: 400 },
    ],
    minMeasure: 8,
  },
  {
    name: 'Qadoqlovchi kunlik maqsadi',
    start: '2026-09-13',
    tiers: [
      { threshold: 35, reward: 20000 },
      { threshold: 45, reward: 40000 },
    ],
    minMeasure: 0,
  },
  {
    name: 'Haydovchi haftalik maqsadi',
    start: '2026-08-31',
    tiers: [
      { threshold: 8, reward: 50000 },
      { threshold: 12, reward: 100000 },
    ],
    minMeasure: 0,
  },
  {
    name: 'Oylik sex rejasi',
    start: '2026-08-01',
    tiers: [
      { threshold: 800, reward: 500000 },
      { threshold: 1000, reward: 1000000 },
    ],
    minMeasure: 100,
  },
];

async function main() {
  process.env.SEED_DATA = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const ds = app.get(DataSource);
    const incentives = app.get(IncentivesService);
    // Bazaning o'z soati — `notifications.created_at` zonasiz ustun.
    const [{ now: startedAt }] = await ds.query(`SELECT now()::timestamp AS now`);
    const [company] = await ds.query(
      `SELECT id FROM companies WHERE name = $1 LIMIT 1`,
      [COMPANY],
    );
    if (!company) throw new Error(`«${COMPANY}» korxonasi topilmadi`);
    const yesterday = shiftDayKey(businessDateKey(new Date()), -1);

    for (const plan of PLANS) {
      const rule = await ds.getRepository(IncentiveRule).findOne({
        where: { companyId: company.id, name: plan.name, archivedAt: IsNull() },
      });
      if (!rule) {
        console.log(`⚠️  «${plan.name}» qoidasi yo'q — o'tkazildi`);
        continue;
      }
      const done = await ds.getRepository(IncentiveDay).count({
        where: { companyId: company.id, ruleId: rule.id },
      });
      if (done) {
        console.log(`•  «${plan.name}» allaqachon hisoblangan (${done} davr) — tegilmadi`);
        continue;
      }
      const versions = await ds.getRepository(IncentiveRuleVersion).find({
        where: { companyId: company.id, ruleId: rule.id, cancelledAt: IsNull() },
        order: { effectiveFrom: 'ASC' },
      });
      if (versions.length !== 1) {
        console.log(`⚠️  «${plan.name}» da ${versions.length} ta versiya — o'tkazildi`);
        continue;
      }
      const start = incentivePeriodRange(plan.start, rule.period).from;
      await ds.getRepository(IncentiveRuleVersion).update(versions[0].id, {
        effectiveFrom: start,
        tiers: plan.tiers,
        minMeasure: plan.minMeasure.toFixed(2),
      });
      await ds.query(`UPDATE incentive_rules SET created_at = $2 WHERE id = $1`, [
        rule.id,
        `${start} 09:00:00`,
      ]);
      const fresh = await ds.getRepository(IncentiveRuleVersion).find({
        where: { companyId: company.id, ruleId: rule.id, cancelledAt: IsNull() },
      });

      // Faqat TUGAGAN davrlar — joriy davrni scheduler o'zi yopadi.
      let count = 0;
      for (let from = start; ; from = nextPeriodStart(from, rule.period)) {
        const range = incentivePeriodRange(from, rule.period);
        if (range.to > yesterday) break;
        if (await incentives.evaluatePeriod(rule, fresh, range.from, range.to)) count += 1;
      }
      console.log(`✅ «${plan.name}» — ${start} dan, ${count} davr hisoblandi`);
    }

    // Xabarlar tranzaksiyadan KEYIN yuboriladi — ular yozilib bo'lsin.
    await new Promise((r) => setTimeout(r, 3000));
    const removed = await ds.query(
      `DELETE FROM notifications
        WHERE company_id = $1 AND type LIKE 'incentive_%' AND created_at >= $2`,
      [company.id, startedAt],
    );
    console.log(`🔕 O'tgan davrlar xabarlari o'chirildi: ${removed[1] ?? 0}`);
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
