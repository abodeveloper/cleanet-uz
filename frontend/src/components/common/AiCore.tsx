import { BrandMark } from './PlatformLogo';

/** Cleanet AI shari (brend tomchisi bilan) — kirish sahifasi va ovozli suhbat. */
export function AiCore({ size }: { size: number }) {
  return (
    <span className="login-core grid size-full place-items-center rounded-full">
      <span
        className="login-core-shine absolute rounded-full"
        style={{ width: size * 0.52, height: size * 0.27, top: size * 0.08, left: size * 0.13 }}
      />
      <span className="relative" style={{ width: size * 0.42, height: size * 0.52 }}>
        <BrandMark className="size-full text-white" />
      </span>
    </span>
  );
}
