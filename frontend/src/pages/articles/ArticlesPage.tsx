import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronRight, Plus, Sparkles } from 'lucide-react';
import { ArticleCover } from '@/components/articles/ArticleCover';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { serviceBaseName, unusedSamples, useArticles, type Article, type ArticleSample, type ArticleStatus } from '@/modules/articles';
import { lowerFirst } from '@/modules/text/join-text';

const TABS: ArticleStatus[] = ['published', 'draft'];

/** «Maqolalar» — mijozlarga foydali maslahatlar (faqat rahbar; egasi «A» chizmani tanlagan, 2026-12-24). */
export function ArticlesPage() {
  const { t, locale } = useTranslation();
  const { data, isLoading } = useArticles();
  const items = useMemo(() => data?.items ?? [], [data]);
  const [picked, setPicked] = useState<ArticleStatus | null>(null);
  const count = (s: ArticleStatus) => items.filter((a) => a.status === s).length;
  // Faqat qoralamasi bor korxona bo'sh tabda qolmasin.
  const tab = picked ?? (count('published') === 0 && count('draft') > 0 ? 'draft' : 'published');
  const shown = items.filter((a) => a.status === tab);
  const samples = unusedSamples(locale, items.map((a) => a.title));

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('articles.title')}
        description={t('articles.subtitle')}
        icon={BookOpen}
        primary={{ label: t('articles.new'), shortLabel: t('common.actions.new'), icon: Plus, to: '/articles/new' }}
      />
      {isLoading ? (
        <LoadingState />
      ) : (
        <>
          {items.length > 0 ? (
            <Tabs value={tab} onValueChange={(v) => setPicked(v as ArticleStatus)}>
              <div className={segmentTabsShell}>
                <TabsList className={segmentTabsList}>
                  {TABS.map((s) => (
                    <TabsTrigger key={s} value={s} className={segmentTabsTrigger}>
                      {t(`articles.tabs.${s}`)}
                      <span className={segmentTabsCountBadge}>{count(s)}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
            </Tabs>
          ) : null}
          <div className={cn('grid items-start gap-4', samples.length > 0 && 'xl:grid-cols-[minmax(0,1fr)_340px]')}>
            {items.length === 0 ? (
              <EmptyState title={t('articles.empty')} description={t('articles.emptyHint')} />
            ) : shown.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center text-sm text-muted-foreground">
                  {t(`articles.emptyTab.${tab}`)}
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {shown.map((a) => (
                  <ArticleRow key={a.id} a={a} />
                ))}
              </div>
            )}
            {samples.length > 0 ? <Samples items={samples} /> : null}
          </div>
        </>
      )}
    </div>
  );
}

function ArticleRow({ a }: { a: Article }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const live = a.status === 'published';
  const when = live
    ? t('articles.row.published', { date: formatDate(a.publishedAt ?? a.createdAt) })
    : t('articles.row.draft', { date: formatDate(a.createdAt) });
  const about = a.service ? `, ${t('articles.row.about', { item: lowerFirst(serviceBaseName(a.service.name)) })}` : '';
  const bot = a.bot.status === 'sent' || a.bot.status === 'sending' ? `. ${t('articles.row.bot', { count: a.bot.sent })}` : '';
  return (
    <Link
      to={`/articles/${a.id}`}
      className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-[var(--shadow-card)] ring-1 ring-border/60 transition-shadow hover:shadow-(--shadow-float) sm:gap-4 sm:p-4"
    >
      <ArticleCover
        article={a}
        className="h-16 w-24 shrink-0 self-start rounded-xl sm:h-[76px] sm:w-28 sm:self-center"
      />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold leading-snug">{a.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {when}
          {about}
          {bot}
        </p>
        {live ? (
          <p className="mt-1.5 text-sm sm:hidden">
            {t('articles.row.phoneStats', { views: a.stats.views, orders: a.stats.orders })}
          </p>
        ) : null}
      </div>
      {live ? (
        <div className="hidden shrink-0 gap-2 text-right sm:flex">
          <Num value={a.stats.views} label={t('articles.row.views')} />
          <Num value={a.stats.orders} label={t('articles.row.orders')} />
        </div>
      ) : null}
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function Num({ value, label }: { value: number; label: string }) {
  return (
    <div className="min-w-20">
      <p className="text-lg font-bold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

/** Tayyor namunalar — «Olish» formani to'ldiradi, chiqarish rahbarning qo'lida. */
function Samples({ items }: { items: ArticleSample[] }) {
  const { t } = useTranslation();
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Sparkles className="size-4 text-primary" aria-hidden />
          {t('articles.samples.title')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('articles.samples.hint')}</p>
      </div>
      <ul className="divide-y divide-border border-t border-border">
        {items.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <span className="text-sm font-medium leading-snug">{s.title}</span>
            <Button asChild size="sm" variant="outline" className="shrink-0">
              <Link to={`/articles/new?sample=${s.key}`} aria-label={`${t('articles.samples.take')}: ${s.title}`}>
                {t('articles.samples.take')}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
