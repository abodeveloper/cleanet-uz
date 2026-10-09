import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityAuditModule } from '../../common/services/security-audit.module';
import { AuthFaceChallenge } from '../../entities/auth-face-challenge.entity';
import { FaceAttemptIncident } from '../../entities/face-attempt-incident.entity';
import { FaceLoginAttempt } from '../../entities/face-login-attempt.entity';
import { UserSession } from '../../entities/user-session.entity';
import { Company } from '../../entities/company.entity';
import { UserFaceProfile } from '../../entities/user-face-profile.entity';
import { User } from '../../entities/user.entity';
import { FaceAuthController } from './face-auth.controller';
import { FaceAttemptsService } from './face-attempts.service';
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
      FaceLoginAttempt,
      FaceAttemptIncident,
      UserSession,
      User,
      Company,
    ]),
    SecurityAuditModule,
  ],
  controllers: [FaceAuthController],
  providers: [FaceAuthService, FaceEngineService, FaceAttemptsService],
  exports: [FaceAuthService],
})
export class FaceAuthModule {}
