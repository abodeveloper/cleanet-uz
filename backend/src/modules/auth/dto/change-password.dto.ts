import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { IsNotCommonPassword } from '../../../common/decorators/is-not-common-password.decorator';

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  @IsNotCommonPassword()
  newPassword: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  confirmPassword: string;
}
