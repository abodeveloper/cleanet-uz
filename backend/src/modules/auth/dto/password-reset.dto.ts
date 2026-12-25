import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsNotCommonPassword } from '../../../common/decorators/is-not-common-password.decorator';

export class RequestPasswordResetDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  phone: string;
}

export class VerifyPasswordResetDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  phone: string;

  @ApiProperty({ example: '4821' })
  @IsString()
  code: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  phone: string;

  @ApiProperty({ example: '4821' })
  @IsString()
  code: string;

  @ApiProperty({ example: 'yangiParol123' })
  @IsString()
  @MinLength(6)
  @IsNotCommonPassword()
  newPassword: string;
}
