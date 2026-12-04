import { BadRequestException } from '@nestjs/common';
import { SmsCodeTemplatesService } from './sms-code-templates.service';
import { codeSmsSamples, customerSmsTemplateSamples } from './customer-sms';

function make(list: { id: number; template: string; originalText: string; status: string }[] | null) {
  const submitted: string[] = [];
  const eskiz = {
    listTemplates: jest.fn(async () => list),
    submitTemplate: jest.fn(async (text: string) => {
      if (list === null) return false;
      if (text.includes('Xato')) throw new Error('bad template');
      submitted.push(text);
      return true;
    }),
  };
  const companies = {
    find: jest.fn(async () => [
      { id: 'a', name: 'Navoiy Gilam', smsName: null },
      { id: 'b', name: 'Xato Gilam', smsName: null },
    ]),
  };
  const svc = new SmsCodeTemplatesService(eskiz as never, companies as never);
  return { svc, submitted, eskiz };
}

describe('SmsCodeTemplatesService — kod matnini Eskiz API orqali yuborish', () => {
  it('bitta kod matni — namunadagi aynan matn ketadi', async () => {
    const { svc, submitted } = make([]);
    const [login] = codeSmsSamples('Navoiy Gilam');
    await svc.submit(`  ${login.text} `);
    expect(submitted).toEqual([login.text]);
  });

  it('erkin matn va korxona nomi o‘zgaruvchan namuna — rad', async () => {
    const { svc, eskiz } = make([]);
    await expect(svc.submit('Salom, aksiya!')).rejects.toBeInstanceOf(BadRequestException);
    const order = customerSmsTemplateSamples().find((s) => s.vars.some((v) => v.kind === 'company'))!;
    await expect(svc.submit(order.text)).rejects.toBeInstanceOf(BadRequestException);
    expect(eskiz.submitTemplate).not.toHaveBeenCalled();
  });

  it('hammasi: Eskiz’da yo‘qlari ketadi, bori va rad etilgani — yo‘q; xato boshqasini to‘xtatmaydi', async () => {
    const cleanet = codeSmsSamples(null)[0].text;
    const { svc, submitted } = make([
      { id: 1, template: '', originalText: cleanet.replace('4812', '1111'), status: 'rejected' },
    ]);
    const res = await svc.submitMissing();
    expect(submitted).toEqual([codeSmsSamples('Navoiy Gilam')[0].text]);
    expect(res.submitted).toBe(1);
    expect(res.failed).toEqual([
      { text: codeSmsSamples('Xato Gilam')[0].text, error: 'bad template' },
    ]);
  });

  it('Eskiz sozlanmagan — tushunarli xato', async () => {
    const { svc } = make(null);
    await expect(svc.submitMissing()).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.submit(codeSmsSamples(null)[0].text)).rejects.toBeInstanceOf(BadRequestException);
  });
});
