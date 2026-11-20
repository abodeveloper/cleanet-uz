import { HomeV3 } from '@/components/v3/Home';
import { homeMetadataV3 } from '@/lib/metadata';

export const metadata = homeMetadataV3('ru');

export default function Page() {
  return <HomeV3 locale="ru" />;
}
