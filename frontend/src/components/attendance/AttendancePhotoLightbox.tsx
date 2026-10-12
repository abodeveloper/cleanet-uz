import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import Lightbox from 'yet-another-react-lightbox';
import { translate } from '@/i18n/translate';
import { appToast } from '@/lib/app-toast';
import { attendanceApi } from '@/modules/attendance';

export interface AttendancePhotoTarget {
  photoId: string;
  /** Rasm ostidagi yozuv: «Umid Qodirov — keldi 09:03». */
  caption: string;
}

/**
 * Belgilash paytidagi surat — loyihadagi boshqa rasmlar bilan BIR XIL
 * katta ko'rinishda (`FacePhotoLightbox` bilan bir xil qoida). Rasm token
 * bilan olinadi va KESHLANMAYDI (`gcTime: 0`): yopilgach xotirada yuz
 * rasmi qolmasin.
 */
export function AttendancePhotoLightbox({
  target,
  onClose,
}: {
  target: AttendancePhotoTarget;
  onClose: () => void;
}) {
  const photo = useQuery({
    queryKey: ['attendance', 'photo', target.photoId],
    queryFn: () => attendanceApi.photo(target.photoId),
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
    appToast.error(translate('attendance.photo.error'));
    onClose();
  }, [photo.isError, onClose]);

  if (!url) {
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
      slides={[{ src: url, alt: target.caption }]}
      render={{ buttonPrev: () => null, buttonNext: () => null }}
    />
  );
}
