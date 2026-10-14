import { Eye, RefreshCw, ScanFace, Trash2 } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useStaffFace } from '@/components/face-auth/useStaffFace';

/**
 * Xodim sahifasida yuz: kiritilganmi, qachon, va o'sha yerning o'zida
 * ko'rish / almashtirish / o'chirish (`useStaffFace` — davomat jadvali va
 * «Xodimlar yuzlari» bilan BIR XIL oynalar). Ilgari xodim sahifasida yuz
 * umuman ko'rinmasdi — uni «Sozlamalar»dan izlash kerak edi.
 * Faqat rahbar: yuzni faqat rahbar boshqaradi.
 */
export function UserFaceCard({
  user,
  className,
}: {
  user: { id: string; fullName: string };
  className?: string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const face = useStaffFace();
  const profile = face.profiles.find((p) => p.userId === user.id);

  return (
    <Card className={className}>
      <SectionHeader
        icon={ScanFace}
        title={t('users.face.title')}
        description={t('users.face.description')}
      />
      <CardContent>
        {face.status.isLoading ? (
          <LoadingState bare />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-sm font-semibold',
                  profile
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400',
                )}
              >
                {t(profile ? 'faceLogin.staff.enrolledShort' : 'faceLogin.staff.filterMissing')}
              </p>
              <p className="text-xs text-muted-foreground">
                {profile
                  ? t('faceLogin.staff.enrolled', { date: formatDateTime(profile.enrolledAt) })
                  : t('users.face.missingHint')}
              </p>
            </div>
            {profile ? (
              <div className="flex flex-wrap gap-2">
                {face.hasPhoto(user.id) && (
                  <Button type="button" variant="outline" size="sm" onClick={() => face.openView(user)}>
                    <Eye className="size-4" />
                    {t('faceLogin.staff.view')}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!face.engineReady}
                  onClick={() => face.openEnroll(user)}
                >
                  <RefreshCw className="size-4" />
                  {t('faceLogin.staff.replace')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => face.openRemove(user)}
                >
                  <Trash2 className="size-4" />
                  {t('faceLogin.staff.remove')}
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={!face.engineReady}
                onClick={() => face.openEnroll(user)}
              >
                <ScanFace className="size-4" />
                {t('faceLogin.staff.enroll')}
              </Button>
            )}
          </div>
        )}
      </CardContent>
      {face.dialogs}
    </Card>
  );
}
