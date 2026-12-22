import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { MAX_MONEY_MESSAGE } from '../constants/money';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Ichki server xatosi';
    // Mashina o'qiydigan qo'shimcha maydonlar (`code` va unga tegishlilari:
    // obuna bloki — `state`, `contacts`; davomat to'sig'i — `reason`; AI —
    // `AI_LIMIT` / `AI_DISABLED`). Ilgari filtr ularni tashlab yuborardi va
    // frontend `code` bo'yicha ochadigan oynalar hech qachon chiqmasdi.
    let extra: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null && 'message' in res) {
        message = (res as { message: string | string[] }).message;
        const body = res as Record<string, unknown>;
        if (typeof body.code === 'string') {
          const { statusCode: _s, message: _m, error: _e, ...rest } = body;
          void _s;
          void _m;
          void _e;
          extra = rest;
        }
      }
      // Fayl hajmi chegarasi (multer) — inglizcha «File too large» o'rniga
      // nima qilish kerakligini aytadigan matn.
      if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
        message = 'Fayl hajmi juda katta. Kichikroq rasm yoki fayl tanlang.';
      }
    } else if (exception instanceof QueryFailedError) {
      // Bazaning xom xatosi foydalanuvchiga CHIQMAYDI: u inglizcha, hech
      // narsa tushuntirmaydi va jadval/ustun nomlarini oshkor qiladi
      // («numeric field overflow» aynan shunday chiqqan edi). To'liq matn
      // faqat server logida.
      console.error(exception);
      const code = (exception.driverError as { code?: string } | undefined)
        ?.code;
      if (code === '22003') {
        // Son ustunga sig'madi — bu foydalanuvchi kiritgan qiymat xatosi.
        status = HttpStatus.BAD_REQUEST;
        message = MAX_MONEY_MESSAGE;
      } else if (code === '23505') {
        // Ikki odam (yoki ikki bosish) bir narsani birga qo'shdi — server
        // buzilgani yo'q, ikkinchisi shunchaki ortiqcha.
        status = HttpStatus.CONFLICT;
        message =
          'Bunday yozuv allaqachon bor. Sahifani yangilab, qaytadan qarang';
      }
    } else if (exception instanceof Error) {
      console.error(exception);
      message = exception.message;
    }

    response.status(status).json({
      ...extra,
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
    });
  }
}
