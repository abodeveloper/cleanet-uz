import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CompaniesModule } from '../companies/companies.module';
import { UploadsController } from './uploads.controller';

@Module({
  imports: [CompaniesModule, AuthModule],
  controllers: [UploadsController],
})
export class UploadsModule {}
