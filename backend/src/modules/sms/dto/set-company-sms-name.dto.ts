import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

/** Super admin: korxonaning SMS'dagi qisqa nomi (bo'sh qator — olib tashlash). */
export class SetCompanySmsNameDto {
  @ApiProperty({ description: 'SMS’dagi qisqa nom (bo‘sh — olib tashlash)' })
  @IsString()
  @MaxLength(40)
  smsName: string;
}
