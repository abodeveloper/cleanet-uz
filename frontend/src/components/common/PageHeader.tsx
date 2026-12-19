import type { LucideIcon } from "lucide-react";
import {
  SceneIllustration,
  emptyDomainFor,
  emptySceneFor,
  type SceneName,
} from '@/components/illustrations';
import { AlertCircle, CheckCircle2, CircleHelp, Inbox } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { useAssistantUiStore } from "@/stores/assistant-ui-store";
import { useAiEnabled } from "@/modules/companies";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { HintTooltip } from "./HintTooltip";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  /**
   * Sarlavha ostidagi kichik meta — masalan «Yangilandi: Bugun 16:48».
   * Tugmalar qatoriga qo‘yilmasin: u yerda «Sahifa haqida» bilan aralashib ketadi.
   */
  meta?: React.ReactNode;
  /**
   * Sahifa amallari — «Sahifa haqida» tugmasi yonida turadi.
   * Standart o'lchamdagi `<Button>` bering: `size="sm"` bersangiz yonidagi
   * yordam tugmasidan past bo'lib qoladi va sarlavha qatori qiyshayadi.
   */
  action?: React.ReactNode;
  icon?: LucideIcon;
  /**
   * Sarlavha YONIDAGI kichik belgi (masalan holat: «Faol»). `meta` ga
   * qo'yilsa u tavsif ostida alohida qatorda yolg'iz qolib, nimaga
   * tegishli ekani bilinmasdi.
   */
  titleAdornment?: React.ReactNode;
  /** false = sahifa yordam tugmasini yashirish */
  showHelp?: boolean;
  /**
   * Yordam tugmasi matni. Default: «Sahifa haqida».
   * Maxsus matn kerak bo‘lsa qo‘lda bering.
   */
  helpLabel?: string;
  /** AI ga yuboriladigan boshlang‘ich savol (ixtiyoriy). */
  helpPrompt?: string;
}

export function PageHeader({
  title,
  description,
  meta,
  action,
  icon: Icon,
  titleAdornment,
  showHelp = true,
  helpLabel,
  helpPrompt,
}: PageHeaderProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const openChat = useAssistantUiStore((s) => s.openChat);
  // Korxonada AI o'chiq bo'lsa yordam tugmasi chat ochib qo'ymasin.
  const aiEnabled = useAiEnabled();

  const helpButtonLabel = helpLabel ?? t('assistant.pageHelp');
  const helpButtonPrompt =
    helpPrompt ??
    t('assistant.pageHelpPrompt', {
      title,
      path: pathname,
      descriptionExtra: description?.trim()
        ? t('assistant.pageHelpDescriptionExtra', {
            description: description.trim(),
          })
        : '',
    });

  // Kompyuterda — yozuvli tugma, telefonda — sarlavha yonida faqat ikonka:
  // yozuvli tugma amallar qatorini ikki qatorga o'rab, ishni ekrandan
  // pastga surib yuborardi (foydalanuvchi ko'rsatgan).
  const helpButton = showHelp && aiEnabled ? (
    <Button
      type="button"
      variant="outline"
      onClick={() => openChat(helpButtonPrompt)}
      className="justify-center gap-2 max-sm:hidden"
    >
      <CircleHelp className="size-4 shrink-0" />
      {helpButtonLabel}
    </Button>
  ) : null;
  const helpIcon = showHelp && aiEnabled ? (
    <HintTooltip label={helpButtonLabel}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => openChat(helpButtonPrompt)}
        aria-label={helpButtonLabel}
        className="size-9 shrink-0 text-muted-foreground sm:hidden"
      >
        <CircleHelp className="size-5" />
      </Button>
    </HintTooltip>
  ) : null;

  const actions =
    helpButton || action ? (
      <div
        className={cn(
          "flex w-full min-w-0 shrink-0 flex-row flex-wrap items-center gap-2 sm:w-auto sm:max-w-full",
          // Telefonda tugmalar qatorni TO'LDIRADI: har xil enda chapga
          // yopishib, o'ngda bo'sh joy qoldirib sochilib turardi (rahbar,
          // 2026-12-19). Faqat ikonkali tugma o'z enida qoladi.
          "max-sm:[&>*:not(.size-10)]:flex-auto max-sm:[&>div>*:not(.size-10)]:flex-auto",
          // Telefonda faqat yordam bo'lsa qator bo'sh qolmasin.
          !action && "max-sm:hidden",
        )}
      >
        {helpButton}
        {action}
      </div>
    ) : null;

  return (
    // Joy yetmasa amallar pastki qatorga tushadi: ilgari sarlavha siqilib,
    // tavsifi tugmalar ostiga kirib ketardi (planshet kengligida).
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
      <div className="flex min-w-0 items-center gap-3.5 max-sm:gap-3 sm:flex-1 sm:basis-72">
        <div className="min-w-0 flex-1">
          {/* Ikonka sarlavha QATORIDA, rangli katagisiz: ikki qatorli matn
              o'rtasiga tekislangan katak na sarlavhaga, na izohga bog'lanib
              osilib turardi (rahbar, 2026-12-18). Izoh esa sahifaning chap
              chizig'idan boshlanadi. */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="flex min-w-0 items-start gap-2 text-lg font-semibold tracking-tight sm:gap-2.5 sm:text-xl">
              {Icon ? (
                // `h-[1lh]` — sarlavha ikki qatorga tushsa ham birinchi qatorda tursin.
                <span className="flex h-[1lh] shrink-0 items-center">
                  <Icon className="size-5 text-primary sm:size-[22px]" aria-hidden />
                </span>
              ) : null}
              <span className="min-w-0">{title}</span>
            </h1>
            {titleAdornment}
          </div>
          {/* Telefonda ham ko'rinadi (foydalanuvchi so'ragan) — lekin ko'pi
              bilan IKKI qator: uzun izoh sarlavhani cho'zib, ishni pastga
              surmasin; to'liq matn `title` da. */}
          {description && (
            <p
              title={description}
              className="mt-0.5 text-xs text-muted-foreground max-sm:line-clamp-2 sm:text-sm"
            >
              {description}
            </p>
          )}
          {meta ? (
            <p className="mt-1 text-[11px] leading-4 text-muted-foreground/80">
              {meta}
            </p>
          ) : null}
        </div>
        {helpIcon}
      </div>
      {actions}
    </div>
  );
}

interface StatCardProps {
  label: string;
  // Odatda matn/raqam, lekin ba'zan holat belgisi (Badge) ham qo'yiladi.
  value: React.ReactNode;
  icon?: LucideIcon;
  trend?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  trend,
  className,
}: StatCardProps) {
  return (
    <Card
      className={cn(
        'bg-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-(--shadow-float)',
        className,
      )}
    >
      <CardContent className="p-3 sm:p-3.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className="truncate text-lg font-semibold tracking-tight tabular-nums">
              {value}
            </p>
            {trend && (
              <p className="text-[11px] font-medium text-primary/80">{trend}</p>
            )}
          </div>
          {Icon && (
            <div className="rounded-md bg-gradient-to-br from-primary/15 to-primary/5 p-2 text-primary">
              <Icon className="size-4" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Bo'sh holat — HAMMA ro'yxat va sahifa shu bilan. Ikonka o'rnida holat rasmi
 * (`SceneIllustration`), SAHIFA VAZIFASIDAN: manzil sohasi (`emptyDomainFor`) —
 * buyurtmalarda varaq, kassada hamyon, mashinalarda turargoh …; filtr/qidiruv —
 * lupa ostida shu sohaning buyumi; «topilmadi» — yo'l ko'rsatkich. Rasm emas, ikonka faqat ataylab (`scene={false}`, masalan
 * obuna qulfi). Joylashuv: rasm tepada, ostida sarlavha, izoh va amal — hamma
 * joyda bir xil o'lcham (bare 200px, karta 240px).
 */
export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Inbox,
  illustration,
  scene,
  bare = false,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: LucideIcon;
  /** Tayyor rasm (holatga xos sahna) — `scene` dan ustun. */
  illustration?: React.ReactNode;
  /** Qaysi sahna; `false` — rasm emas, ikonka. Berilmasa ikonkadan tanlanadi. */
  scene?: SceneName | false;
  /** Tashqi Card ichida — o'z kartasini chizmaydi (`LoadingState` kabi). */
  bare?: boolean;
}) {
  // Rasm sahifa vazifasidan: manzil → soha (buyurtma, pul, mijoz …).
  const domain = emptyDomainFor(useLocation().pathname);
  const resolved = scene === undefined ? emptySceneFor(Icon, domain) : scene;
  const picture =
    illustration ??
    (resolved ? <SceneIllustration key={resolved} scene={resolved} domain={domain} /> : null);
  const iconBox = (
    <div className={bare ? 'relative mb-4' : 'relative mb-5'}>
      <div className="absolute inset-0 -z-10 rounded-full bg-primary/10 blur-2xl" />
      <div
        className={cn(
          'flex items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 text-primary ring-1 ring-primary/15',
          bare ? 'size-14' : 'size-16',
        )}
      >
        <Icon className={bare ? 'size-7' : 'size-8'} strokeWidth={1.75} />
      </div>
    </div>
  );
  const body = (
    <>
      {picture ? (
        <div className={cn('mb-2 w-full', bare ? 'max-w-[200px]' : 'max-w-[240px]')}>{picture}</div>
      ) : (
        iconBox
      )}
      <p className={cn('font-semibold tracking-tight text-balance', bare ? 'text-base' : 'text-lg')}>{title}</p>
      {description && (
        <p className={cn('max-w-sm text-sm text-muted-foreground', bare ? 'mt-1' : 'mt-1.5')}>{description}</p>
      )}
      {action && <div className={bare ? 'mt-5' : 'mt-6'}>{action}</div>}
    </>
  );
  if (bare) {
    return (
      <div className={cn('flex flex-col items-center justify-center px-6 text-center', picture ? 'py-8' : 'py-12 sm:py-14')}>
        {body}
      </div>
    );
  }
  return (
    <Card className="border-dashed border-border/70 bg-gradient-to-b from-card to-muted/25 shadow-[var(--shadow-card)]">
      <CardContent
        className={cn(
          'flex flex-col items-center justify-center px-6 text-center',
          picture ? 'py-8 sm:py-10' : 'py-16 sm:py-20',
        )}
      >
        {body}
      </CardContent>
    </Card>
  );
}

export function LoadingState({
  label,
  bare = false,
  kind,
}: {
  label?: string;
  /** Tashqi Card ichida — o‘z kartasini chizmaydi (ikki qavatli card bo‘lmasin). */
  bare?: boolean;
  /**
   * Matn: sahifa ochilayotganda `page`, bo‘lim/karta/oyna ichida `data`.
   * Berilmasa: `bare` → data, aks holda page.
   */
  kind?: "page" | "data";
}) {
  const { t } = useTranslation();
  const scope = kind ?? (bare ? "data" : "page");
  const text =
    label ??
    t(scope === "data" ? "common.loadingData" : "common.loadingPage");

  const body = (
    <div
      className={
        bare
          ? "relative flex flex-col items-center justify-center gap-7 px-6 py-12 sm:py-14"
          : "relative flex flex-col items-center justify-center gap-7 px-6 py-16 sm:py-20"
      }
    >
      <div
        className="relative size-[4.25rem]"
        role="status"
        aria-live="polite"
        aria-label={text}
      >
        <span
          aria-hidden
          className="absolute inset-[11px] rounded-full bg-primary/20 blur-md motion-safe:animate-pulse"
        />
        <span
          aria-hidden
          className="absolute inset-0 rounded-full border-[3px] border-primary/12"
        />
        <span
          aria-hidden
          className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-primary border-r-primary/35 motion-safe:animate-spin motion-safe:[animation-duration:0.85s]"
        />
        <span
          aria-hidden
          className="absolute inset-[10px] rounded-full border-[2.5px] border-transparent border-b-primary/50 motion-safe:animate-spin motion-safe:[animation-duration:1.4s] motion-safe:[animation-direction:reverse]"
        />
        <span className="absolute inset-0 flex items-center justify-center">
          <span
            aria-hidden
            className="size-2.5 rounded-full bg-primary shadow-[0_0_0_5px_rgb(20_211_75/0.16)]"
          />
        </span>
      </div>

      <div className="flex w-full max-w-[15rem] flex-col items-center gap-3 text-center">
        <p className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
          {text}
        </p>
        <div
          aria-hidden
          className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted"
        >
          <div className="loading-bar-indeterminate h-full w-2/5 rounded-full bg-gradient-to-r from-primary/25 via-primary to-primary/25" />
        </div>
      </div>
    </div>
  );

  if (bare) {
    return body;
  }

  return (
    <Card className="relative overflow-hidden border-border/70 shadow-[var(--shadow-card)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_38%,rgb(20_211_75/0.10),transparent_70%)]"
      />
      <CardContent className="relative p-0">{body}</CardContent>
    </Card>
  );
}

/**
 * Ro'yxat/jadval ko'rinishidagi loading — bir nechta skeleton qatorlar bilan
 * asl kontent tuzilishini taqlid qiladi (spinnerdan ko'ra silliqroq ko'rinadi).
 *
 * `table` — jadval (Card ichidagi qatorlar).
 * `cards` — alohida Card kartochkalar (`PaginatedListView bare`).
 */
export function ListLoadingState({
  rows = 5,
  bare = false,
  variant = 'table',
}: {
  rows?: number;
  bare?: boolean;
  variant?: 'table' | 'cards';
}) {
  if (variant === 'cards') {
    return (
      <div className="space-y-4">
        {Array.from({ length: rows }).map((_, i) => (
          <Card key={i} className="overflow-hidden shadow-[var(--shadow-card)]">
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Skeleton className="h-5 w-28 rounded-md" />
                <div className="flex gap-2">
                  <Skeleton className="h-6 w-16 rounded-full" />
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-2/5 rounded-full" />
                <Skeleton className="h-3.5 w-1/3 rounded-full" />
              </div>
              <Skeleton className="h-4 w-24 rounded-full" />
              <div className="flex flex-wrap gap-2 pt-1">
                <Skeleton className="h-8 w-24 rounded-md" />
                <Skeleton className="h-8 w-20 rounded-md" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const skeletonRows = (
    <div className="divide-y divide-border">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3 rounded-full" />
            <Skeleton className="h-3 w-1/2 rounded-full" />
          </div>
          <Skeleton className="hidden h-3.5 w-20 rounded-full sm:block" />
          <Skeleton className="h-7 w-16 rounded-md" />
        </div>
      ))}
    </div>
  );

  if (bare) {
    return skeletonRows;
  }

  return (
    <Card className="overflow-hidden shadow-[var(--shadow-card)]">
      <CardContent className="p-0">{skeletonRows}</CardContent>
    </Card>
  );
}

export function ErrorAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertCircle className="size-4" />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function SuccessAlert({ message }: { message: string }) {
  return (
    <Alert variant="success">
      <CheckCircle2 className="size-4" />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
