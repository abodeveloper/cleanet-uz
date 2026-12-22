import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Xodim bosh sahifasidagi bo'lak sarlavhasi va o'ngidagi havola. */
export function HomeHeading({ children, link, aside }: { children: ReactNode; link?: { to: string; label: string }; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-0.5">
      <h3 className="text-base font-semibold">{children}</h3>
      {aside ? <span className="text-sm text-muted-foreground">{aside}</span> : null}
      {link ? (
        <Link to={link.to} className="tap inline-flex items-center gap-0.5 text-sm font-medium text-muted-foreground hover:text-foreground">
          {link.label}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
