import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import Lightbox from 'yet-another-react-lightbox';
import { translate } from '@/i18n/translate';
import { appToast } from '@/lib/app-toast';
import { faceAuthApi } from '@/modules/face-auth';

/**
 * Kiritilgan yuz rasmi — boshqa rasmlar bilan BIR XIL katta ko'rinishda
 * (`UserAvatar`, nuqson rasmlari shu Lightbox'ni ishlatadi). Alohida oyna
 * yasalsa rasm kichik qutiga qamalib, ikkinchi xil «rasm ko'rish» paydo
 * bo'lardi.
 *
 * Rasm token bilan olinadi va KESHLANMAYDI (`gcTime: 0`): yopilgach
 * xotirada biometrik rasm qolmasin.
 */
export function FacePhotoLightbox({
  userId,
  userName,
  onClose,
}: {
  userId: string;
  userName: string;
  onClose: () => void;
}) {
  const photo = useQuery({
    queryKey: ['face-auth', 'photo', userId],
    queryFn: () => faceAuthApi.photo(userId),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });

  const url = useMemo(
    () => (photo.data ? URL.createObjectURL(photo.data) : null),
    [photo.data],
  );
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  useEffect(() => {
    if (!photo.isError) return;
    appToast.error(translate('faceLogin.staff.photoError'));
    onClose();
  }, [photo.isError, onClose]);

  if (!url) {
    // Lightbox bilan bir xil qora fon — rasm kelguncha ekran sakramasin.
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90">
        <Loader2 className="size-8 animate-spin text-white" />
      </div>
    );
  }

  return (
    <Lightbox
      open
      close={onClose}
      slides={[{ src: url, alt: userName }]}
      render={{ buttonPrev: () => null, buttonNext: () => null }}
    />
  );
}
