import { DirIndexView } from '@/components/v3/DirPage';
import { INDEX_META } from '@/content/dirs-meta';
import { dirMetadata } from '@/lib/metadata';

export const metadata = dirMetadata('ru', '/imkoniyatlar', INDEX_META.ru);

export default function Page() {
  return <DirIndexView locale="ru" />;
}
