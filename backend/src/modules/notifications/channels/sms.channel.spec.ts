import { NotificationChannel } from '../../../common/enums';
import type { CustomerSmsService } from '../../sms/customer-sms.service';
import type { EskizSmsService } from '../../sms/eskiz-sms.service';
import { SmsChannel } from './sms.channel';

describe('SmsChannel', () => {
  const base = {
    channel: NotificationChannel.SMS,
    to: '+998901112233',
    text: 'Toza Gilam: № 7 buyurtmangiz tayyor, olib ketishingiz mumkin.',
    companyId: 'c1',
  };
  let gate: { claim: jest.Mock; finish: jest.Mock };
  let eskiz: { deliver: jest.Mock };
  let channel: SmsChannel;

  beforeEach(() => {
    gate = {
      claim: jest.fn().mockResolvedValue({ id: 's1' }),
      finish: jest.fn(),
    };
    eskiz = { deliver: jest.fn().mockResolvedValue({ id: 'e1' }) };
    channel = new SmsChannel(
      gate as unknown as CustomerSmsService,
      eskiz as unknown as EskizSmsService,
    );
  });

  it('shablonsiz (smsKind yo‘q) xabar yuborilmaydi', async () => {
    await channel.send({ ...base, meta: {} });
    expect(gate.claim).not.toHaveBeenCalled();
    expect(eskiz.deliver).not.toHaveBeenCalled();
  });

  it('korxona o‘chirgan / chegara / takror — claim null bo‘lsa yuborilmaydi', async () => {
    gate.claim.mockResolvedValue(null);
    await channel.send({ ...base, meta: { smsKind: 'ready' } });
    expect(eskiz.deliver).not.toHaveBeenCalled();
  });

  it('yuboradi va izni «sent» qiladi, dedupe kalit uzatiladi', async () => {
    await channel.send({
      ...base,
      meta: { smsKind: 'ready', orderId: 'o1', smsDedupeKey: 'a1:sms:+998' },
    });
    expect(gate.claim).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'ready',
        orderId: 'o1',
        dedupeKey: 'a1:sms:+998',
        segments: 1,
      }),
    );
    expect(gate.finish).toHaveBeenCalledWith({ id: 's1' }, 'sent', 'e1', null);
  });

  it('Eskiz xatosi — iz «failed», xato tashqariga chiqmaydi', async () => {
    eskiz.deliver.mockRejectedValue(new Error('Balans yetarli emas'));
    await expect(
      channel.send({ ...base, meta: { smsKind: 'ready' } }),
    ).resolves.toBeUndefined();
    expect(gate.finish).toHaveBeenCalledWith(
      { id: 's1' },
      'failed',
      null,
      'Balans yetarli emas',
      { rejected: false },
    );
  });
});
