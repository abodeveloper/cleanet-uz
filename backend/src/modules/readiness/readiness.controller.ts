import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import { ReadinessService } from './readiness.service';

// Faqat rahbar: bandlarning hammasi uning sozlamasi (narx, ish haqi,
// kassa). Faqat O'QISH: band nima sozlanganini BAZADAN o'qiydi — uni
// yopadigan tugma ham, belgi ham yo'q. Boshqa xodim to'siqqa urilganda xato matni rahbarga murojaat
// qilishni aytadi.
@ApiTags('Ishga tayyorlik')
@ApiBearerAuth()
@Controller('readiness')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class ReadinessController {
  constructor(private readonly readinessService: ReadinessService) {}

  @Get()
  @ApiOperation({ summary: 'Korxonaning ishga tayyorlik ro‘yxati' })
  get() {
    return this.readinessService.get();
  }
}
