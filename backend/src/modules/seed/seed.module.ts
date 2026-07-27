import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';
import { AuthModule } from '../auth/auth.module';
import { SeedService } from './seed.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Company, User, Service, Customer]),
    AuthModule,
  ],
  providers: [SeedService],
})
export class SeedModule {}
