import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { ASSISTANT_ROLES } from '../assistant-roles';
import { AssistantTalkService } from './assistant-talk.service';
import { StartTalkDto, TalkBeatDto } from './dto';

/**
 * Cheklov IP bo'yicha, bitta tsexdagi hamma xodim esa bitta IP dan chiqadi:
 * «tirikman» belgisi (har kishidan daqiqada 3 ta) kichik chegarada suhbatlarni
 * uzib qo'yardi. Bitta odamni kunlik daqiqa ushlaydi (`talkMinutes`).
 */
@ApiTags('AI yordamchi — ovozli suhbat')
@ApiBearerAuth()
@Controller('ai/assistant/talk')
@Roles(...ASSISTANT_ROLES)
export class AssistantTalkController {
  constructor(private readonly talk: AssistantTalkService) {}

  @Get()
  @ApiOperation({ summary: 'Ovozli suhbat ochiqmi va bugun qancha vaqt qoldi' })
  status(@CurrentUser() user: AuthUser) {
    return this.talk.status(user);
  }

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Ovozli suhbatni boshlash' })
  start(@Body() dto: StartTalkDto, @CurrentUser() user: AuthUser) {
    return this.talk.start(dto, user);
  }

  @Post(':id/beat')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 300 } })
  @ApiOperation({ summary: 'Suhbat davom etyapti / tugadi (vaqt va sarf)' })
  beat(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TalkBeatDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.talk.beat(id, dto, user);
  }

  @Post(':id/reconnect')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Uzilgan suhbatga qayta ulanish' })
  reconnect(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.talk.reconnect(id, user);
  }
}
