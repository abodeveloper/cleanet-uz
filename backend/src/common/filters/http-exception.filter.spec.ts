import { BadRequestException, HttpException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { MAX_MONEY_MESSAGE } from '../constants/money';
import { HttpExceptionFilter } from './http-exception.filter';

/**
 * Bazaning xom xatosi foydalanuvchiga chiqmasligi kerak. Ilgari juda katta
 * summa kiritilganda ekranda «numeric field overflow» turardi.
 */
describe('HttpExceptionFilter', () => {
  const run = (exception: unknown) => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as never;
    const spy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    new HttpExceptionFilter().catch(exception, host);
    spy.mockRestore();
    return {
      status: status.mock.calls[0][0],
      message: json.mock.calls[0][0].message,
    };
  };
  const dbError = (code: string, message: string) =>
    new QueryFailedError(
      'INSERT …',
      [],
      Object.assign(new Error(message), { code }),
    );

  it('son ustunga sig‘masa — 400 va tushunarli matn', () => {
    expect(run(dbError('22003', 'numeric field overflow'))).toEqual({
      status: 400,
      message: MAX_MONEY_MESSAGE,
    });
  });

  it('takroriy yozuv — 409 va tushunarli matn, server xatosi emas', () => {
    const out = run(
      dbError('23505', 'duplicate key value violates unique constraint "UQ_x"'),
    );
    expect(out.status).toBe(409);
    expect(out.message).toContain('allaqachon bor');
    expect(out.message).not.toContain('UQ_x');
  });

  it('boshqa baza xatosi — umumiy matn, SQL tafsiloti oshkor bo‘lmaydi', () => {
    const out = run(dbError('42703', 'column "abc" does not exist'));
    expect(out.status).toBe(500);
    expect(out.message).toBe('Ichki server xatosi');
  });

  it('servis yozgan xato matni o‘zgarmaydi', () => {
    expect(run(new BadRequestException('Summa manfiy'))).toEqual({
      status: 400,
      message: 'Summa manfiy',
    });
  });

  it('`code` li xato — qo‘shimcha maydonlari mijozga yetadi', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as never;
    new HttpExceptionFilter().catch(
      new HttpException(
        {
          message: 'Avval keldim deng',
          code: 'ATTENDANCE_CHECK_IN_REQUIRED',
          reason: 'not_checked_in',
        },
        403,
      ),
      host,
    );
    expect(json.mock.calls[0][0]).toMatchObject({
      statusCode: 403,
      message: 'Avval keldim deng',
      code: 'ATTENDANCE_CHECK_IN_REQUIRED',
      reason: 'not_checked_in',
    });
  });

  it("`code` siz xato — Nest'ning qo‘shimcha `error` maydoni chiqmaydi", () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as never;
    new HttpExceptionFilter().catch(
      new BadRequestException('Summa manfiy'),
      host,
    );
    expect(Object.keys(json.mock.calls[0][0]).sort()).toEqual([
      'message',
      'statusCode',
      'timestamp',
    ]);
  });
});
