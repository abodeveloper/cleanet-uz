import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ModulePageView } from '@/components/v2/ModulePageView';
import { getDict } from '@/content';
import { getModule, moduleSlugs } from '@/content/modules';
import { moduleMetadata } from '@/lib/metadata';

export const dynamicParams = false;
export const generateStaticParams = () => moduleSlugs().map((slug) => ({ slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = getModule('ru', slug);
  return page ? moduleMetadata('ru', page) : {};
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = getModule('ru', slug);
  if (!page) notFound();
  const story = page.story ?? getDict('ru').stories.find((s) => s.id === slug);
  return <ModulePageView page={{ ...page, story: story && { ...story, href: undefined } }} locale="ru" />;
}
