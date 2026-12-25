import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { RolesGuard } from '../../common/guards/roles.guard';
import { TenantService } from '../../common/services/tenant.service';
import { COMPANY_ASSIGNABLE_ROLES, UserRole } from '../../common/enums';
import {
  buildAvatarUrl,
  buildLogoFilename,
  buildLogoUrl,
  buildPhotoFilename,
  ensureUploadDir,
} from '../../common/utils/upload-files.util';
import { AuthService } from '../auth/auth.service';
import { CompaniesService } from '../companies/companies.service';

/**
 * Fayl yuklayotgan foydalanuvchi — SO'ROVNING O'ZIDAN (`req.user`).
 *
 * Multer `destination` ni fayl oqimi hodisasidan chaqiradi va u yerda
 * `TenantContext` (AsyncLocalStorage) ko'rinmasligi mumkin: so'rov tanasi
 * proksi orqali bo'laklab kelganda kontekst yo'qolardi va serverda profil
 * rasmi «Foydalanuvchi aniqlanmadi» bilan rad etilardi (lokalda sezilmasdi).
 * `req.user` ni JWT guard interceptorlardan OLDIN qo'yadi.
 */
function uploader(req: unknown): AuthUser | undefined {
  return (req as { user?: AuthUser }).user;
}

@ApiTags('Yuklash')
@ApiBearerAuth()
@Controller('uploads')
@UseGuards(RolesGuard)
export class UploadsController {
  constructor(
    private readonly companiesService: CompaniesService,
    private readonly tenantService: TenantService,
    private readonly authService: AuthService,
  ) {}

  @Post('evidence')
  @Roles(...COMPANY_ASSIGNABLE_ROLES)
  @ApiOperation({ summary: 'Dalil/chek rasmini yuklash' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          cb(null, ensureUploadDir());
        },
        filename: (_req, file, cb) => {
          cb(null, buildPhotoFilename(file.originalname));
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (
          !file.mimetype.startsWith('image/') ||
          file.mimetype === 'image/svg+xml'
        ) {
          return cb(
            new BadRequestException('Faqat rasm fayllari qabul qilinadi'),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  uploadEvidence(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Rasm fayli topilmadi');
    }
    return { url: `/uploads/${file.filename}` };
  }

  @Post('logo')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Korxona logosini yuklash' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, _file, cb) => {
          const companyId = uploader(req)?.companyId;
          if (!companyId) {
            return cb(new BadRequestException('Korxona aniqlanmadi'), '');
          }
          cb(null, ensureUploadDir('logos', companyId));
        },
        filename: (_req, file, cb) => {
          cb(null, buildLogoFilename(file.originalname));
        },
      }),
      limits: { fileSize: 2 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const allowed = [
          'image/png',
          'image/jpeg',
          'image/webp',
          'image/svg+xml',
        ];
        if (!allowed.includes(file.mimetype)) {
          return cb(
            new BadRequestException(
              'Logo uchun PNG, JPG, WEBP yoki SVG formatidan foydalaning',
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadLogo(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Logo fayli topilmadi');
    }

    const companyId = this.tenantService.requireCompanyId();
    const logoUrl = buildLogoUrl(companyId, file.filename);
    const company = await this.companiesService.updateMyLogo(logoUrl);

    return {
      url: logoUrl,
      company,
    };
  }

  @Post('avatar')
  @ApiOperation({ summary: 'Profil rasmini yuklash' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, _file, cb) => {
          const userId = uploader(req)?.userId;
          if (!userId) {
            return cb(new BadRequestException('Foydalanuvchi aniqlanmadi'), '');
          }
          cb(null, ensureUploadDir('avatars', userId));
        },
        filename: (_req, file, cb) => {
          cb(null, buildPhotoFilename(file.originalname));
        },
      }),
      limits: { fileSize: 2 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const allowed = ['image/png', 'image/jpeg', 'image/webp'];
        if (!allowed.includes(file.mimetype)) {
          return cb(
            new BadRequestException(
              'Rasm uchun PNG, JPG yoki WEBP formatidan foydalaning',
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadAvatar(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) {
      throw new BadRequestException('Rasm fayli topilmadi');
    }

    const userId = user.userId;

    const avatarUrl = buildAvatarUrl(userId, file.filename);
    // Yuz belgisi joriy tokendan — aks holda avatar almashtirish yuz majburiy
    // korxonada odamni tizimdan chiqarib yuborardi.
    const result = await this.authService.updateAvatar(
      userId,
      avatarUrl,
      Boolean(user.face),
      user.sid ?? null,
    );

    return {
      url: avatarUrl,
      ...result,
    };
  }
}
