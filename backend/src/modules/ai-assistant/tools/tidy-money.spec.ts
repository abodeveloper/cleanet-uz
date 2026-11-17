import { tidyMoney } from './assistant-data-tools.service';

describe('tidyMoney', () => {
  it('xom summa guruhlanadi', () => {
    expect(tidyMoney('Narx: 150000.00 so‘m')).toBe('Narx: 150 000 so‘m');
  });
  it('allaqachon guruhlangan summa buzilmaydi', () => {
    expect(tidyMoney('Chiqim 2 815 000 so‘m, narx 15 000 so‘m')).toBe(
      'Chiqim 2 815 000 so‘m, narx 15 000 so‘m',
    );
  });
});
