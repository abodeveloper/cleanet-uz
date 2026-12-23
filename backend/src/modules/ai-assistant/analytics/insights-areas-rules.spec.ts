import { slowestOperator } from './insights-areas-rules';

const op = (name: string, contacted: number, median: number | null) => ({
  name,
  contacted,
  medianFirstContactMin: median,
});

describe('eng sekin javob beradigan operator', () => {
  it('jamoadan sezilarli sekin bo‘lsa — ismi va vaqti', () => {
    expect(
      slowestOperator([op('Jasur', 52, 46), op('Dilnoza', 26, 7)], 35),
    ).toEqual({ name: 'Jasur', minutes: 46, team: 35 });
  });

  it('kichik farq, yolg‘iz odam yoki kam murojaat — jim', () => {
    expect(
      slowestOperator([op('Jasur', 52, 38), op('Dilnoza', 26, 30)], 35),
    ).toBeNull();
    expect(slowestOperator([op('Jasur', 52, 90)], 35)).toBeNull();
    expect(
      slowestOperator([op('Jasur', 52, 36), op('Yangi', 3, 400)], 35),
    ).toBeNull();
    expect(slowestOperator([op('A', 9, 90), op('B', 9, 10)], null)).toBeNull();
  });
});
