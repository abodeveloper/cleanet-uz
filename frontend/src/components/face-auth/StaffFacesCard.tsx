import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, RefreshCw, ScanFace, Search, Trash2 } from 'lucide-react';
import { api } from '@/api';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { InfoCallout, LoadingState, UserAvatar } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { FACE_STAFF_KEY, type FaceStaffRow } from './face-staff';
import { useStaffFace } from './useStaffFace';

type StaffRow = FaceStaffRow;

/**
 * «Sozlamalar → Xodimlar yuzlari» — yuz kiritiladigan YAGONA joy.
 *
 * Yuz xodimniki va bir marta kiritiladi; uni ikki MUSTAQIL funksiya
 * ishlatadi — yuz orqali kirish va davomat. Avval yuzlar ro'yxati «Yuz
 * orqali kirish» tabining ichida edi: faqat davomatni yoqqan korxona yuz
 * kiritish uchun o'chiq turgan boshqa funksiya sahifasiga yuborilardi
 * (foydalanuvchi: «juda chalkash»). Ikkala tab endi shu yerga havola beradi.
 */
export function StaffFacesCard() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();
  const me = useAuthStore((s) => s.user);

  const [search, setSearch] = useState('');

  const face = useStaffFace();
  const { status, openEnroll } = face;
  const staff = useQuery({
    queryKey: FACE_STAFF_KEY,
    queryFn: () =>
      api
        .get<{ data: StaffRow[] }>('/users', {
          params: { isActive: 'true', limit: 100 },
        })
        .then((r) => r.data.data ?? []),
  });

  if (status.isLoading || staff.isLoading || !status.data) {
    return <LoadingState kind="data" />;
  }

  const { engineReady, required, profiles } = status.data;
  const enrolledAt = new Map(profiles.map((p) => [p.userId, p.enrolledAt]));
  const hasPhoto = new Set(
    profiles.filter((p) => p.hasPhoto).map((p) => p.userId),
  );
  const all = staff.data ?? [];
  const missing = all.filter((u) => !enrolledAt.has(u.id));
  const enrolledCount = all.length - missing.length;

  // O'zi tepada, keyin yuzi kiritilmaganlar — ish qolgan qatorlar ko'rinsin.
  const rank = (u: StaffRow) =>
    u.id === me?.id ? 0 : enrolledAt.has(u.id) ? 2 : 1;
  const query = search.trim().toLowerCase();
  const rows = all
    .filter((u) => !query || u.fullName.toLowerCase().includes(query))
    .sort((a, b) => rank(a) - rank(b) || a.fullName.localeCompare(b.fullName));

  // Ikki bo'lim: ish qolganlar tepada. Yuz orqali kirish yoniq paytda
  // kiritilmaganlar kira olmayapti — bo'lim nuqtasi qizil.
  const groups = [
    {
      key: 'missing',
      label: t('faceLogin.staff.filterMissing'),
      dot: required ? 'bg-destructive' : 'bg-amber-500',
      rows: rows.filter((u) => !enrolledAt.has(u.id)),
    },
    {
      key: 'enrolled',
      label: t('faceLogin.staff.enrolledShort'),
      dot: 'bg-emerald-500',
      rows: rows.filter((u) => enrolledAt.has(u.id)),
    },
  ].filter((g) => g.rows.length > 0);

  const percent = all.length ? (enrolledCount / all.length) * 100 : 0;

  return (
    <div className="space-y-4">
      <InfoCallout tone="info">{t('faceLogin.staff.sharedNote')}</InfoCallout>
      {!engineReady && (
        <InfoCallout tone="warning">{t('faceLogin.settings.engineMissing')}</InfoCallout>
      )}
      <Card>
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0 space-y-0.5">
                <p className="text-base font-semibold">
                  {t('faceLogin.staff.title')}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t(
                    missing.length > 0
                      ? 'faceLogin.staff.left'
                      : 'faceLogin.staff.allEnrolled',
                    { count: missing.length },
                  )}
                </p>
              </div>
              <p className="shrink-0 text-2xl font-bold tabular-nums tracking-tight">
                {enrolledCount}
                <span className="text-muted-foreground/60"> / {all.length}</span>
              </p>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={all.length}
              aria-valuenow={enrolledCount}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>

          {all.length > 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('faceLogin.staff.search')}
                className="pl-9"
              />
            </div>
          )}

          {rows.length === 0 ? (
            <p className="rounded-xl bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
              {t('faceLogin.staff.empty')}
            </p>
          ) : (
            groups.map((group) => (
              <section key={group.key} className="space-y-1">
                <h3 className="flex items-center gap-2 px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <span className={cn('size-1.5 rounded-full', group.dot)} />
                  {group.label}
                  <span className="font-medium tabular-nums opacity-70">
                    {group.rows.length}
                  </span>
                </h3>
                <ul>
                  {group.rows.map((u) => {
                    const at = enrolledAt.get(u.id);
                    return (
                      <li
                        key={u.id}
                        className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-muted/50"
                      >
                        <UserAvatar
                          avatarUrl={u.avatarUrl}
                          fullName={u.fullName}
                          className="size-10 shrink-0"
                          fallbackClassName={cn(
                            'font-semibold',
                            at
                              ? 'bg-primary/15 text-primary'
                              : 'bg-muted text-muted-foreground',
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 text-sm font-semibold">
                            <span className="truncate">{u.fullName}</span>
                            {u.id === me?.id && (
                              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-px text-[11px] font-medium text-primary">
                                {t('faceLogin.staff.you')}
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {labels.roles[u.role] ?? u.role}
                            {at && (
                              <span className="hidden sm:inline">
                                {' · '}
                                {t('faceLogin.staff.enrolled', {
                                  date: formatDate(at),
                                })}
                              </span>
                            )}
                          </p>
                        </div>
                        {at ? (
                          <div className="flex shrink-0 items-center">
                            {hasPhoto.has(u.id) && (
                              <RowIconButton
                                label={t('faceLogin.staff.view')}
                                onClick={() => face.openView(u)}
                              >
                                <Eye className="size-4" />
                              </RowIconButton>
                            )}
                            <RowIconButton
                              label={t('faceLogin.staff.replace')}
                              disabled={!engineReady}
                              onClick={() => openEnroll(u)}
                            >
                              <RefreshCw className="size-4" />
                            </RowIconButton>
                            <RowIconButton
                              label={t('faceLogin.staff.remove')}
                              danger
                              onClick={() => face.openRemove(u)}
                            >
                              <Trash2 className="size-4" />
                            </RowIconButton>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="shrink-0"
                            disabled={!engineReady}
                            onClick={() => openEnroll(u)}
                          >
                            <ScanFace className="size-4 text-primary" />
                            <span className="sm:hidden">
                              {t('faceLogin.staff.enrollShort')}
                            </span>
                            <span className="hidden sm:inline">
                              {t('faceLogin.staff.enroll')}
                            </span>
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </CardContent>
      </Card>

      {face.dialogs}
    </div>
  );
}

/** Qatordagi ixcham amal — nomi `title` va ekran o'quvchisi uchun. */
function RowIconButton({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className={cn(
        'size-8 rounded-full p-0 text-muted-foreground hover:bg-muted sm:size-9',
        danger ? 'hover:text-destructive' : 'hover:text-foreground',
      )}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
