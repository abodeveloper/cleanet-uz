import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { shiftDay } from '../analytics/business-stats-rules';
import { AttendanceService } from '../../attendance/attendance.service';
import type {
  AssistantActionProposal,
  AssistantActionResult,
  MarkAbsentParams,
  ProposeOutcome,
} from './assistant-actions';
import { peopleIn, strangeSurname, wordsOf } from './people-in-text';
import type { AbsenceRequest } from './staff-day-rules';

const none = (reason: string): ProposeOutcome => ({
  proposals: [],
  rejected: [reason],
});

/** «Kelmadi» deb belgilash — «Davomat» sahifasidagi qo'lda tuzatishning o'zi. */
@Injectable()
export class AssistantAttendanceActionsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly attendance: AttendanceService,
  ) {}

  /** `null` — gapda xodim ismi yo'q («mijoz kelmadi») — oddiy savol yo'lida. */
  async propose(
    message: string,
    req: AbsenceRequest,
    user: AuthUser,
    sign: (
      type: 'mark_absent',
      params: MarkAbsentParams,
    ) => Promise<AssistantActionProposal>,
  ): Promise<ProposeOutcome | null> {
    const staff = await this.db.query<{ id: string; name: string }[]>(
      `SELECT id, full_name AS name FROM users
        WHERE company_id = $1 AND is_active AND role::text <> 'super_admin'`,
      [user.companyId],
    );
    const said = wordsOf(message);
    const found = peopleIn(said, staff);
    if (!found.length || strangeSurname(said, staff)) return null;
    if (found.length > 1) {
      return none(
        `Bir nechta xodim mos keldi: ${found.map((p) => p.name).join(', ')}. Familiyasini ham yozing`,
      );
    }
    const [company] = await this.db.query<{ on: boolean }[]>(
      `SELECT attendance_enabled AS "on" FROM companies WHERE id = $1`,
      [user.companyId],
    );
    if (!company?.on) return none('Korxonada davomat yuritilmaydi');
    const who = found[0];
    if (who.id === user.userId) {
      return none('O‘z davomatingizni o‘zingiz belgilay olmaysiz');
    }
    if (req.day === null) {
      return none(
        'Bu yerdan faqat bugun yoki kecha uchun yoziladi. Kelajak kunga davomat yozib bo‘lmaydi, eski kunni «Davomat» sahifasida tuzating',
      );
    }
    if (!req.kind) {
      return none(
        'Nega kelmagani aytilmagan: kasal, javob olgan (ta’til) yoki sababsiz',
      );
    }
    const today = businessDateKey(new Date());
    const workDate = req.day === 0 ? today : shiftDay(today, -1);
    const now = await this.recordOf(who.id, workDate);
    if (now?.came) {
      return none(
        `${who.name} shu kuni kelgan deb belgilangan. «Kelmadi» deb yozilsa kelgan vaqti o‘chadi, shuning uchun «Davomat» sahifasida o‘zingiz tuzating`,
      );
    }
    if (now?.kind === req.kind) {
      return none(`${who.name} uchun shu kun allaqachon shunday yozilgan`);
    }
    return {
      proposals: [
        await sign('mark_absent', {
          staffId: who.id,
          staffName: who.name,
          workDate,
          kind: req.kind,
          note: message.trim().replace(/\s+/g, ' ').slice(0, 300),
        }),
      ],
      rejected: [],
    };
  }

  private async recordOf(userId: string, workDate: string) {
    const [row] = await this.db.query<{ came: boolean; kind: string | null }[]>(
      `SELECT check_in_at IS NOT NULL AS came, absence_kind AS kind
         FROM attendance_records WHERE user_id = $1 AND work_date = $2`,
      [userId, workDate],
    );
    return row ?? null;
  }

  async confirm(
    p: MarkAbsentParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    // Karta turgan paytda odam kelib belgilangan bo'lishi mumkin.
    if ((await this.recordOf(p.staffId, p.workDate))?.came) {
      throw new BadRequestException(
        `${p.staffName} kelgan deb belgilandi, «kelmadi» yozilmadi`,
      );
    }
    await this.attendance.upsertManual(user, {
      userId: p.staffId,
      workDate: p.workDate,
      absenceKind: p.kind,
      note: p.note,
    });
    return {
      ok: true,
      type: 'mark_absent',
      staffName: p.staffName,
      kind: p.kind,
    };
  }
}
