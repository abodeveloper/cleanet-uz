/** Bezak uchun QR'ga o'xshash to'r (haqiqiy kod emas). Seed bir xil — server va mijoz bir xil chizadi. */
export function QrGrid({ seed }: { seed: number }) {
  let s = seed;
  const cells: boolean[] = [];
  for (let i = 0; i < 81; i++) {
    s = (s * 9301 + 49297) % 233280;
    const r = i % 9;
    const c = Math.floor(i / 9);
    const corner = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
    const eye = (r === 1 && c === 1) || (r === 1 && c === 7) || (r === 7 && c === 1);
    cells.push(corner ? (r % 2 === 0 || c % 2 === 0) && !eye : s / 233280 > 0.5);
  }
  return (
    <div className="qr" aria-hidden="true">
      {cells.map((on, i) => (on ? <i key={i} /> : <span key={i} />))}
    </div>
  );
}
