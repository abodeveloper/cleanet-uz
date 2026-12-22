import {
  Component,
  lazy,
  Suspense,
  useLayoutEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { WifiOff } from 'lucide-react';
import { EmptyState, LoadingState } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n/useTranslation';
import { ChunkLoadError, loadChunk } from './load-chunk';
import { holdSplash, openSplash } from './splash';

export type LazyPage<P> = ComponentType<P> & { preload: () => Promise<unknown> };

function PageFallback() {
  useLayoutEffect(holdSplash, []);
  return <LoadingState />;
}

/** Atrofida menyu yo'q sahifa: bo'sh ekranda aylana emas, ochilish ekrani (logo). */
function FullScreenFallback() {
  useLayoutEffect(openSplash, []);
  return null;
}

function ChunkErrorState() {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={WifiOff}
      scene={false}
      title={t('common.pageLoadError.title')}
      description={t('common.pageLoadError.description')}
      action={
        <Button type="button" onClick={() => window.location.reload()}>
          {t('common.pageLoadError.reload')}
        </Button>
      }
    />
  );
}

/** Faqat yuklanmagan bo'lakni ushlaydi; koddagi xato avvalgidek yuqoriga o'tadi. */
class ChunkErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  render() {
    const { error } = this.state as { error: unknown };
    if (error instanceof ChunkLoadError) return <ChunkErrorState />;
    if (error) throw error;
    return this.props.children;
  }
}

/**
 * Sahifa alohida bo'lak: kod faqat ochilganda yuklanadi.
 *
 * `Suspense` HAR sahifaning o'zida, `<Outlet />` atrofida bitta umumiy emas:
 * router o'tishni `startTransition` da qiladi va umumiy chegara eski sahifani
 * muzlatib turardi — sekin internetda bosilgan havola «ishlamagandek» ko'rinadi.
 *
 * `fullScreen` — menyudan tashqaridagi sahifa: kutishda logo ko'rinadi.
 */
export function lazyPage<P extends object>(
  load: () => Promise<ComponentType<P>>,
  { fullScreen = false }: { fullScreen?: boolean } = {},
): LazyPage<P> {
  let ready: ComponentType<P> | null = null;
  let job: Promise<ComponentType<P>> | null = null;
  const preload = () => {
    job ??= loadChunk(load).then(
      (page) => (ready = page),
      (error: unknown) => {
        job = null;
        throw error;
      },
    );
    return job;
  };
  // Har ochilishda yangi: `lazy` xatoni eslab qoladi va internet qaytgach ham
  // menyudan qayta kirilgan sahifa xato ko'rsataverardi. Yuklash baribir bitta (`job`).
  const pending = () =>
    lazy(() => preload().then((page) => ({ default: page }))) as unknown as ComponentType<P>;

  function Page(props: P) {
    // Yuklab bo'lingan sahifa kutish ekranisiz chiziladi. Tanlov ochilishda bir
    // marta: keyin almashsa sahifa qayta o'rnatilib, holati yo'qolardi.
    const [Content] = useState<ComponentType<P>>(() => ready ?? pending());
    return (
      <ChunkErrorBoundary>
        <Suspense fallback={fullScreen ? <FullScreenFallback /> : <PageFallback />}>
          <Content {...props} />
        </Suspense>
      </ChunkErrorBoundary>
    );
  }
  return Object.assign(Page, { preload });
}
