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
import { LinePlacesDto, SavePlaceAreaDto } from './dto/place-areas.dto';
import { PlaceAreasService } from './place-areas.service';

/** Joy sozlamasi korxona rahbarida — boshqa joy sozlamalari bilan bir xil. */
@ApiTags('Tsexdagi joy hududlari')
@ApiBearerAuth()
@Controller('place-areas')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class PlaceAreasController {
  constructor(private readonly areas: PlaceAreasService) {}

  @Get()
  @ApiOperation({ summary: 'Har bosqich hududlari va bo‘limlarning tanlovi' })
  overview() {
    return this.areas.overview();
  }

  @Put('lines/:lineId')
  @ApiOperation({ summary: 'Bo‘lim har bosqichda qaysi hududni ishlatadi' })
  setLine(
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @Body() dto: LinePlacesDto,
  ) {
    return this.areas.setLinePlaces(lineId, dto);
  }

  @Post(':stage')
  create(@Param('stage') stage: string, @Body() dto: SavePlaceAreaDto) {
    return this.areas.saveArea(stage, null, dto);
  }

  @Put(':stage/:id')
  update(
    @Param('stage') stage: string,
    @Param('id') id: string,
    @Body() dto: SavePlaceAreaDto,
  ) {
    return this.areas.saveArea(stage, id, dto);
  }

  @Delete(':stage/:id')
  remove(@Param('stage') stage: string, @Param('id') id: string) {
    return this.areas.removeArea(stage, id);
  }
}
