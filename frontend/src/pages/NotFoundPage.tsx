import { ArrowLeft, Home } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/common';
import { emptyDomainFor } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';

/**
 * Mavjud bo'lmagan manzil. Ilgari jimgina Bosh sahifaga otilardi va odam
 * nima bo'lganini bilmasdi (eski havola, xato yozilgan manzil).
 */
export function NotFoundPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Bo'lim ichida (SMS jo'natma, buyurtma …) topilmasa — lupa o'sha bo'limning
  // narsasi ustida; adashgan furgon faqat noma'lum manzilda. Rejected
  // (2026-11-30, rahbar): hamma joyda bitta «404» furgoni — voqelikka mos emas.
  const inSection = emptyDomainFor(useLocation().pathname) !== 'general';
  return (
    <div className="mx-auto max-w-2xl pt-6">
      <EmptyState
        scene={inSection ? 'searchEmpty' : 'notFound'}
        title={t('notFoundPage.title')}
        description={t('notFoundPage.description')}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" onClick={() => navigate(-1)}>
              <ArrowLeft className="size-4" />
              {t('notFoundPage.back')}
            </Button>
            <Button asChild>
              <Link to="/">
                <Home className="size-4" />
                {t('notFoundPage.home')}
              </Link>
            </Button>
          </div>
        }
      />
    </div>
  );
}
