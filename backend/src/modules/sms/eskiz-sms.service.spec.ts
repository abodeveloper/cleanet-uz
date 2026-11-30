import type { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { EskizSendRejectedError, EskizSmsService } from './eskiz-sms.service';
import { ESKIZ_API_BASE } from './eskiz-sms.util';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('EskizSmsService', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;
  let service: EskizSmsService;
  let getEskizConfig: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    getEskizConfig = jest.fn().mockResolvedValue({
      email: 'otp@cleanet.uz',
      password: 'secret',
      from: '4546',
    });
    service = new EskizSmsService({
      getEskizConfig,
      isSmsEnabled: jest.fn().mockResolvedValue(true),
    } as unknown as PlatformSettingsService);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('aniq rad (4xx), noto‘g‘ri raqam va kira olmaslik — EskizSendRejectedError; 5xx — oddiy xato', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: { token: 't' } }));
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { message: 'bad template' }));
    await expect(service.deliver('+998901112233', 'x')).rejects.toBeInstanceOf(EskizSendRejectedError);
    fetchMock.mockResolvedValueOnce(jsonResponse(502, {}));
    const fiveXx = service.deliver('+998901112233', 'x');
    await expect(fiveXx).rejects.toThrow();
    await expect(fiveXx).rejects.not.toBeInstanceOf(EskizSendRejectedError);
    await expect(service.deliver('123', 'x')).rejects.toBeInstanceOf(EskizSendRejectedError);
    getEskizConfig.mockResolvedValue({ email: 'new@cleanet.uz', password: 'p', from: '4546' });
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { message: 'no' }));
    await expect(service.deliver('+998901112233', 'x')).rejects.toBeInstanceOf(EskizSendRejectedError);
  });

  it('returns false when credentials are missing', async () => {
    getEskizConfig.mockResolvedValue({
      email: null,
      password: null,
      from: '4546',
    });
    await expect(service.send('+998901234567', 'hi')).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('logs in then sends multipart SMS', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: { token: 'tok-1' },
          message: 'token_generated',
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, { id: 'msg-9', status: 'waiting' }),
      );

    await expect(
      service.send(
        '+998901234567',
        'Cleanet platformasidagi hisobingiz parolini tiklash uchun kod: 1234. Kodni hech kimga bermang.',
      ),
    ).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(`${ESKIZ_API_BASE}/api/auth/login`);
    expect(fetchMock.mock.calls[1][0]).toBe(
      `${ESKIZ_API_BASE}/api/message/sms/send`,
    );
    const sendInit = fetchMock.mock.calls[1][1] as RequestInit;
    expect(sendInit.headers).toEqual({ Authorization: 'Bearer tok-1' });
    expect(sendInit.body).toBeInstanceOf(FormData);
    const form = sendInit.body as FormData;
    expect(form.get('mobile_phone')).toBe('998901234567');
    expect(form.get('from')).toBe('4546');
  });

  it('refreshes token on 401 and retries send', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, { data: { token: 'old' }, message: 'token_generated' }),
      )
      .mockResolvedValueOnce(jsonResponse(401, { message: 'Token has expired' }))
      .mockResolvedValueOnce(
        jsonResponse(200, { data: { token: 'new' }, message: 'token_generated' }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { id: 42, status: 'waiting' }));

    await expect(service.send('998901234567', 'hi')).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[2][0]).toBe(`${ESKIZ_API_BASE}/api/auth/refresh`);
    expect(fetchMock.mock.calls[2][1]).toMatchObject({
      method: 'PATCH',
      headers: { Authorization: 'Bearer old' },
    });
    expect(fetchMock.mock.calls[3][1]).toMatchObject({
      headers: { Authorization: 'Bearer new' },
    });
  });

  it('re-logins when credentials change after a cached token', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, { data: { token: 'tok-a' }, message: 'ok' }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { id: 1 }))
      .mockResolvedValueOnce(
        jsonResponse(200, { data: { token: 'tok-b' }, message: 'ok' }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { id: 2 }));

    await service.send('998901234567', 'one');
    getEskizConfig.mockResolvedValue({
      email: 'other@cleanet.uz',
      password: 'other',
      from: '4546',
    });
    await service.send('998901234567', 'two');

    expect(fetchMock.mock.calls[0][0]).toBe(`${ESKIZ_API_BASE}/api/auth/login`);
    expect(fetchMock.mock.calls[2][0]).toBe(`${ESKIZ_API_BASE}/api/auth/login`);
  });
});
