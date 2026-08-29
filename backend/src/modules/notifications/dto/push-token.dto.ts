import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/**
 * Mobil qurilma tokeni. Faqat Expo formati qabul qilinadi — boshqa satr
 * kelsa, u Expo Push xizmatida baribir ishlamaydi va bazani axlat bilan
 * to'ldiradi.
 */
export class RegisterPushTokenDto {
  @ApiProperty({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' })
  @IsString()
  @MaxLength(200)
  @Matches(/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/, {
    message: "Token Expo formatida bo'lishi kerak",
  })
  token: string;

  @ApiPropertyOptional({ enum: ['ios', 'android'] })
  @IsOptional()
  @IsIn(['ios', 'android'])
  platform?: 'ios' | 'android';
}

export class UnregisterPushTokenDto {
  @ApiProperty()
  @IsString()
  @MaxLength(200)
  token: string;
}
