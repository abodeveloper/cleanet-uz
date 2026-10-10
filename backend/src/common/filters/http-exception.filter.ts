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

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null && 'message' in res) {
        message = (res as { message: string | string[] }).message;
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
      }
    } else if (exception instanceof Error) {
      console.error(exception);
      message = exception.message;
    }

    response.status(status).json({
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
    });
  }
}
