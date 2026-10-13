import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import { ConfirmDialog } from '@/components/common';
import { faceAuthApi } from '@/modules/face-auth';
import { FaceEnrollDialog } from './FaceEnrollDialog';
import { FacePhotoLightbox } from './FacePhotoLightbox';
import { FACE_STATUS_KEY } from './face-staff';

/** Yuz amali qo'llanadigan xodim — ism va id yetarli. */
export interface FaceTarget {
  id: string;
  fullName: string;
}

/**
 * Bitta xodimning yuzi ustidagi amallar: ko'rish, kiritish/almashtirish,
 * o'chirish — oynalari bilan. Yuz ko'rsatilgan HAR joyda shu ishlatiladi
 * («Xodimlar yuzlari» ro'yxati, davomat jadvalidagi «Yuz» katagi): odam
 * «Kiritilgan» degan yozuvni ko'rgan joyning O'ZIDA rasmni ochib, almashtira
 * yoki o'chira olsin — boshqa tabga yuborilmasin. Qoidalar (rozilik, kesh,
 * xabar) ikki nusxa bo'lib ajralib ketmasligi uchun bitta joyda.
 *
 * `dialogs` ni komponent oxirida chizing.
 */
export function useStaffFace() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: FACE_STATUS_KEY, queryFn: faceAuthApi.status });

  const [enrollFor, setEnrollFor] = useState<FaceTarget | null>(null);
  const [removeFor, setRemoveFor] = useState<FaceTarget | null>(null);
  const [viewFor, setViewFor] = useState<FaceTarget | null>(null);
  const closeView = useCallback(() => setViewFor(null), []);

  // Yuz holati davomat sozlamalarida ham ko'rinadi — ikkalasi yangilansin.
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: FACE_STATUS_KEY });
    void queryClient.invalidateQueries({ queryKey: ['attendance'] });
  };

  const enroll = useMutation({
    mutationFn: ({ userId, photo }: { userId: string; photo: Blob }) => {
      const form = new FormData();
      form.append('photo', photo, 'face.jpg');
      form.append('consent', 'true');
      return faceAuthApi.enroll(userId, form);
    },
    onSuccess: () => {
      setEnrollFor(null);
      appToast.success('faceLogin.enroll.savedToast');
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (userId: string) => faceAuthApi.remove(userId),
    onSuccess: () => {
      setRemoveFor(null);
      appToast.success('faceLogin.enroll.removedToast');
      refresh();
    },
  });

  const profiles = status.data?.profiles ?? [];
  const required = status.data?.required ?? false;
  const isEnrolled = (userId: string) => profiles.some((p) => p.userId === userId);
  /** Rasm kiritilishidan oldingi izlarda rasm yo'q — «Ko'rish» chiqmaydi. */
  const hasPhoto = (userId: string) =>
    profiles.some((p) => p.userId === userId && p.hasPhoto);

  const dialogs = (
    <>
      {enrollFor && (
        <FaceEnrollDialog
          userName={enrollFor.fullName}
          replacing={isEnrolled(enrollFor.id)}
          isPending={enroll.isPending}
          error={enroll.error}
          onSubmit={(photo) => enroll.mutate({ userId: enrollFor.id, photo })}
          onClose={() => setEnrollFor(null)}
        />
      )}

      {viewFor && (
        <FacePhotoLightbox
          userId={viewFor.id}
          userName={viewFor.fullName}
          onClose={closeView}
        />
      )}

      {removeFor && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRemoveFor(null)}
          title={t('faceLogin.staff.removeTitle')}
          description={t(
            required
              ? 'faceLogin.staff.removeLocked'
              : 'faceLogin.staff.removeDescription',
            { name: removeFor.fullName },
          )}
          confirmLabel={t('faceLogin.staff.remove')}
          isLoading={remove.isPending}
          error={remove.error ? getErrorMessage(remove.error) : null}
          onConfirm={() => remove.mutate(removeFor.id)}
        />
      )}
    </>
  );

  return {
    status,
    engineReady: status.data?.engineReady ?? false,
    required,
    profiles,
    hasPhoto,
    openEnroll: (u: FaceTarget) => {
      enroll.reset();
      setEnrollFor(u);
    },
    openView: (u: FaceTarget) => setViewFor(u),
    openRemove: (u: FaceTarget) => {
      remove.reset();
      setRemoveFor(u);
    },
    dialogs,
  };
}
