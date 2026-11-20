import { DirIndexView } from '@/components/v3/DirPage';
import { INDEX_META } from '@/content/dirs-meta';
import { dirMetadata } from '@/lib/metadata';

export const metadata = dirMetadata('uz', '/imkoniyatlar', INDEX_META.uz);

export default function Page() {
  return <DirIndexView locale="uz" />;
}
