/** Brend belgisi — `brand/mark.svg` bilan bir xil path (suv tomchisi ichida gilam rombi). */
export const MARK_PATH =
  'M12 2.4C12 2.4 4.8 10.7 4.8 15.2C4.8 19.18 7.98 22.4 12 22.4C16.02 22.4 19.2 19.18 19.2 15.2C19.2 10.7 12 2.4 12 2.4ZM12 10.6L15.9 15.3L12 20L8.1 15.3Z';

export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="3 1.4 18 22" width={size} height={Math.round(size * 1.2)} aria-hidden="true">
      <path fill="#14d34b" fillRule="evenodd" d={MARK_PATH} />
    </svg>
  );
}
