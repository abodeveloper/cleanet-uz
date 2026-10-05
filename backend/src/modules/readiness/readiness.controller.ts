import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { ReviewReadinessDto } from './dto/readiness.dto';
import { ReadinessService } from './readiness.service';

// Faqat rahbar: bandlarning hammasi uning sozlamasi (narx, ish haqi,
// kassa). Boshqa xodim to'siqqa urilganda xato matni rahbarga murojaat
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

  @Post('review')
  @ApiOperation({ summary: '«Ko‘rib chiqdim» belgisini qo‘yish/olish' })
  review(@Body() dto: ReviewReadinessDto, @CurrentUser() user: AuthUser) {
    return this.readinessService.review(dto, user);
  }
}
