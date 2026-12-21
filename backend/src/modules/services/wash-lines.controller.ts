import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { MultiJobPolicy } from '../../common/settings/place-areas';
import { SaveWashLineDto, WashLineWorkerDto } from './dto/service.dto';
import { WashLinesService } from './wash-lines.service';

@ApiTags('Yuvish bo‘limlari')
@ApiBearerAuth()
@Controller('wash-lines')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class WashLinesController {
  constructor(private readonly washLines: WashLinesService) {}

  @Get()
  @ApiOperation({ summary: 'Bo‘limlar, kategoriyalari va tsex xodimlari' })
  overview() {
    return this.washLines.overview();
  }

  @Post()
  create(@Body() dto: SaveWashLineDto) {
    return this.washLines.save(null, dto);
  }

  /** Faqat rahbar: qo'shimcha ish xodimga qo'shimcha haq ham demak. */
  @Put('workers/:workerId')
  setWorker(
    @Param('workerId', ParseUUIDPipe) workerId: string,
    @Body() dto: WashLineWorkerDto,
  ) {
    return this.washLines.setWorker(workerId, dto);
  }

  /** Korxona default siyosati — bo'limda aniq siyosat belgilanmagan bo'lsa qo'llaniladi. */
  @Put('default-policy')
  setDefaultPolicy(@Body() body: { policy: MultiJobPolicy }) {
    return this.washLines.setDefaultPolicy(body.policy);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveWashLineDto) {
    return this.washLines.save(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.washLines.remove(id);
  }
}
