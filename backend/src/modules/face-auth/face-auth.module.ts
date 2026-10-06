import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityAuditModule } from '../../common/services/security-audit.module';
import { AuthFaceChallenge } from '../../entities/auth-face-challenge.entity';
import { Company } from '../../entities/company.entity';
import { UserFaceProfile } from '../../entities/user-face-profile.entity';
import { User } from '../../entities/user.entity';
import { FaceAuthController } from './face-auth.controller';
import { FaceAuthService } from './face-auth.service';
import { FaceEngineService } from './face-engine.service';

/**
 * Yuz orqali kirish. Bog'lanish bir tomonga: `auth` va `companies` shu
 * modulni biladi, bu modul ularni bilmaydi (token faqat `AuthService` da).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserFaceProfile,
      AuthFaceChallenge,
      User,
      Company,
    ]),
    SecurityAuditModule,
  ],
  controllers: [FaceAuthController],
  providers: [FaceAuthService, FaceEngineService],
  exports: [FaceAuthService],
})
export class FaceAuthModule {}
