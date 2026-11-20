import { DirIndexView } from '@/components/v3/DirPage';
import { INDEX_META } from '@/content/dirs-meta';
import { dirMetadata } from '@/lib/metadata';

export const metadata = dirMetadata('oz', '/imkoniyatlar', INDEX_META.oz);

export default function Page() {
  return <DirIndexView locale="oz" />;
}
