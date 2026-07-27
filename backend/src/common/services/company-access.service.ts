import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import {
  getCompanyAccessDeniedMessage,
  isCompanyAccessAllowed,
} from '../utils/company-access.util';

@Injectable()
export class CompanyAccessService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  async assertAccess(companyId: string): Promise<void> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });

    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }

    if (!isCompanyAccessAllowed(company)) {
      throw new ForbiddenException(getCompanyAccessDeniedMessage(company));
    }
  }
}
