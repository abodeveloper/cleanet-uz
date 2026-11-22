import { attributeComplaints, type WorkRow } from './quality-attribution-rules';

const w = (over: Partial<WorkRow>): WorkRow => ({
  orderId: 'o1',
  itemId: 'i1',
  role: 'washer',
  workerId: 'sardor',
  name: 'Sardor',
  share: 1,
  ...over,
});

describe('attributeComplaints — kimning ishiga shikoyat', () => {
  const work = [
    w({ workerId: 'sardor', name: 'Sardor', share: 0.6 }),
    w({ workerId: 'akmal', name: 'Akmal', share: 0.4 }),
    w({ role: 'packager', workerId: 'doston', name: 'Doston' }),
    w({ itemId: 'i2', workerId: 'akmal', name: 'Akmal' }),
    w({ itemId: 'i2', role: 'packager', workerId: 'doston', name: 'Doston' }),
  ];
  const drivers = [
    { orderId: 'o1', role: 'driver' as const, workerId: 'aziz', name: 'Aziz' },
    { orderId: 'o1', role: 'delivery_driver' as const, workerId: 'bekzod', name: 'Bekzod' },
  ];
  const run = (reason: string | null, itemIds: string[], saidOkBy: string | null = null) =>
    attributeComplaints({
      worked: work,
      workedDrivers: drivers,
      complaintWork: work,
      complaintDrivers: drivers,
      complaints: [{ orderId: 'o1', itemIds, reason, saidOkBy }],
    }).rows;
  const of = (rows: ReturnType<typeof run>, id: string, group?: string) =>
    rows.find((r) => r.id === id && (!group || r.group === group));

  it("dog' — faqat o'sha buyumni yuvganlarga, ulushiga qarab", () => {
    const rows = run('stain', ['i1']);
    expect(of(rows, 'sardor')?.complaints).toBe(0.6);
    expect(of(rows, 'akmal', 'wash')?.complaints).toBe(0.4);
    expect(of(rows, 'doston')?.complaints).toBe(0);
    expect(of(rows, 'bekzod')?.complaints).toBe(0);
  });

  it('buyum aytilmasa — hamma buyumlar', () => {
    const rows = run('stain', []);
    expect(of(rows, 'akmal', 'wash')?.complaints).toBe(1.4);
  });

  it('shikastlangan — qadoqlaganga ham; kech — faqat haydovchilarga', () => {
    expect(of(run('damaged', ['i1']), 'doston')?.complaints).toBe(1);
    const late = run('late', ['i1']);
    expect(of(late, 'bekzod')?.complaints).toBe(1);
    expect(of(late, 'aziz')?.complaints).toBe(1);
    expect(of(late, 'sardor')?.complaints).toBe(0);
  });

  it('muomala — yetkazgan haydovchiga, narx — hech kimga', () => {
    const service = run('service', []);
    expect(of(service, 'bekzod')?.complaints).toBe(1);
    expect(of(service, 'aziz')?.complaints).toBe(0);
    expect(run('price', []).every((r) => r.complaints === 0)).toBe(true);
  });

  it('«Hammasi joyida» deb topshirib, keyin shikoyat — yashirilgan', () => {
    expect(of(run('stain', ['i1'], 'bekzod'), 'bekzod')?.hidden).toBe(1);
  });

  it('kichik namunada foiz yo`q', () => {
    expect(of(run('stain', ['i1']), 'sardor')?.rate).toBeNull();
  });
});
