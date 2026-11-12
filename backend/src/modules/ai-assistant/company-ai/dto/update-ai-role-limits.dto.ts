import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';

/** Rol → kunlik savol soni. Tozalash servisda (`sanitizeAiRoleLimits`). */
export class UpdateAiRoleLimitsDto {
  @ApiProperty({
    example: { manager: 30, operator: 15, driver: 0 },
    description: '0 — shu rolga AI yo‘q',
  })
  @IsObject()
  limits: Record<string, number>;
}
