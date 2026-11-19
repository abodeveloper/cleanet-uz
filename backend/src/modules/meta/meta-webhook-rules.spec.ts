import { createHmac } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  describeWebhook,
  validSignature,
  verifyChallenge,
} from './meta-webhook-rules';

describe('Meta webhook qoidalari', () => {
  describe('tekshiruv (GET)', () => {
    const q = (token: string) => ({
      'hub.mode': 'subscribe',
      'hub.verify_token': token,
      'hub.challenge': '1158201444',
    });

    it("so'z mos bo'lsa challenge o'zgarmay qaytadi", () => {
      expect(verifyChallenge(q('abc'), 'abc')).toBe('1158201444');
    });

    it("so'z mos emas, sozlanmagan yoki rejim boshqa — rad", () => {
      expect(verifyChallenge(q('xyz'), 'abc')).toBeNull();
      expect(verifyChallenge(q('abc'), null)).toBeNull();
      expect(
        verifyChallenge({ ...q('abc'), 'hub.mode': 'unsubscribe' }, 'abc'),
      ).toBeNull();
    });
  });

  describe('imzo (POST)', () => {
    const body = Buffer.from('{"object":"instagram","entry":[]}');
    const sign = (secret: string) =>
      `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

    it("to'g'ri imzo qabul qilinadi", () => {
      expect(validSignature(body, sign('s3cret'), 's3cret')).toBe(true);
    });

    it('boshqa sir, buzilgan tana, imzosiz, sirsiz — rad', () => {
      expect(validSignature(body, sign('other'), 's3cret')).toBe(false);
      expect(validSignature(Buffer.from('{}'), sign('s3cret'), 's3cret')).toBe(
        false,
      );
      expect(validSignature(body, undefined, 's3cret')).toBe(false);
      expect(validSignature(body, sign('s3cret'), null)).toBe(false);
      expect(validSignature(undefined, sign('s3cret'), 's3cret')).toBe(false);
      expect(validSignature(body, 'sha1=abc', 's3cret')).toBe(false);
    });
  });

  it("log ko'rinishida xabar matni yo'q, tuzilishi bor", () => {
    const line = describeWebhook({
      object: 'instagram',
      entry: [
        {
          id: '178414',
          messaging: [
            {
              sender: { id: '1' },
              recipient: { id: '2' },
              timestamp: 1,
              message: {
                mid: 'm1',
                text: 'Assalomu alaykum, gilam yuvasizmi?',
              },
            },
          ],
        },
      ],
    });
    expect(line).toBe('instagram 178414:[message]');
    expect(line).not.toContain('gilam');
  });

  it('server xom tanani saqlaydi va App Secret shifrlanadi', () => {
    const main = readFileSync(join(__dirname, '../../main.ts'), 'utf8');
    expect(main).toMatch(/rawBody:\s*true/);
    const svc = readFileSync(
      join(__dirname, '../platform-settings/platform-settings.service.ts'),
      'utf8',
    );
    expect(svc).toMatch(/row\.metaAppSecret = this\.seal\(/);
    expect(svc).toMatch(/appSecret: this\.open\(row\.metaAppSecret\)/);
  });
});
