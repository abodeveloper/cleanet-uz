import { IsBoolean, IsIn } from 'class-validator';
import {
  READINESS_REVIEWABLE,
  type ReadinessKey,
} from '../../../common/settings/company-readiness';

export class ReviewReadinessDto {
  // Faqat defaulti ishlaydigan bandlar: to'siqni «ko'rib chiqdim» bilan
  // yopib bo'lmaydi — u haqiqatan sozlanmaguncha tizim to'xtatadi.
  @IsIn(READINESS_REVIEWABLE as readonly string[])
  key: ReadinessKey;

  @IsBoolean()
  reviewed: boolean;
}
