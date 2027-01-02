import { ChevronRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { guideTextParts } from '@/modules/guide';

export interface GuideStepView {
  key: string;
  text: string;
  href?: string;
  hrefLabel?: string;
}

/** Yo'riqnoma qadamlari: raqam, matn va (boshqa sahifada bo'lsa) o'sha sahifa tugmasi. */
export function GuideSteps({ steps, onNavigate }: { steps: GuideStepView[]; onNavigate: () => void }) {
  const { pathname } = useLocation();
  return (
    <ol className="px-4 pb-4">
      {steps.map((step, i) => (
        <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
          {/* Qadamlarni ulovchi chiziq */}
          {i < steps.length - 1 ? (
            <span className="absolute left-[13px] top-7 bottom-0 w-px bg-border" aria-hidden />
          ) : null}
          <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-primary/30 bg-card text-xs font-semibold text-primary">
            {i + 1}
          </span>
          <div className="min-w-0 space-y-2 pt-0.5">
            <p className="text-sm leading-relaxed">
              {guideTextParts(step.text).map((p, n) =>
                p.strong ? (
                  <strong key={n} className="font-semibold">
                    {p.text}
                  </strong>
                ) : (
                  p.text
                ),
              )}
            </p>
            {step.href && !pathname.startsWith(step.href) ? (
              <Button asChild variant="outline" size="sm" className="h-9">
                <Link to={step.href} onClick={onNavigate}>
                  {step.hrefLabel}
                  <ChevronRight className="size-3.5" />
                </Link>
              </Button>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
