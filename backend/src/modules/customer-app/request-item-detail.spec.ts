import { requestItemDetail } from '../../common/utils/request-item-detail.util';

describe('requestItemDetail', () => {
  it('o‘lchamsiz gilam — faqat soni', () => {
    expect(requestItemDetail({ count: 3, sizes: [] }, 'sq_meter')).toBe('3 ta');
  });
  it('o‘lchamli — soni va o‘lchamlar', () => {
    expect(
      requestItemDetail(
        {
          count: 2,
          sizes: [
            { w: 2, l: 3 },
            { w: 1.5, l: 2 },
          ],
        },
        'sq_meter',
      ),
    ).toBe('2 ta, 2×3; 1,5×2 m');
  });
  it('soni o‘lchamlardan ko‘p — soni saqlanadi', () => {
    expect(
      requestItemDetail({ count: 3, sizes: [{ w: 2, l: 3 }] }, 'sq_meter'),
    ).toBe("3 ta, 2×3 m (2 tasi o'lchamsiz)");
  });
  it('kg', () => {
    expect(requestItemDetail({ count: 5 }, 'kg')).toBe('5 kg');
  });
});
