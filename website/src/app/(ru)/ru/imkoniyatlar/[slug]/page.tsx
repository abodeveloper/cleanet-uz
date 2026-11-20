import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DirPageView } from '@/components/v3/DirPage';
import { dirSlugs, getDir } from '@/content/dirs';
import { dirPageMetadata } from '@/lib/metadata';

export const dynamicParams = false;
export const generateStaticParams = () => dirSlugs().map((slug) => ({ slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = getDir('ru', slug);
  return page ? dirPageMetadata('ru', page) : {};
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = getDir('ru', slug);
  if (!page) notFound();
  return <DirPageView page={page} locale="ru" />;
}
