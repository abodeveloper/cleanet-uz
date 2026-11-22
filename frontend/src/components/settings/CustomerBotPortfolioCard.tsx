import { useState } from 'react';
import { ArrowDown, ArrowUp, EyeOff, Images, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { ConfirmDialog, ImageUpload, SectionHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Switch } from '@/components/ui/switch';
import { appToast } from '@/lib/app-toast';
import { mediaUrl } from '@/lib/media-url';
import {
  portfolioApi,
  useDeletePortfolioItem,
  usePortfolio,
  usePortfolioServices,
  useReorderPortfolio,
  useSavePortfolioItem,
  type PortfolioItem,
} from '@/modules/portfolio';

/** Backend `PORTFOLIO_MAX_ITEMS` bilan bir xil. */
const MAX_ITEMS = 60;
const NO_SERVICE = '__none__';

/**
 * Korxona ishlari — «oldin / keyin» juftliklari. Mijoz ularni botdagi
 * «🖼 Ishlarimiz» tugmasida (albom) va «Kabinet» da (solishtirish) ko'radi.
 * Buyurtma rasmlaridan olinMAYDI — rahbar o'zi tanlab joylaydi.
 */
export function CustomerBotPortfolioCard() {
  const { t } = useTranslation();
  const { data: items = [], isLoading } = usePortfolio();
  const reorder = useReorderPortfolio();
  const remove = useDeletePortfolioItem();
  const save = useSavePortfolioItem();
  const [editing, setEditing] = useState<PortfolioItem | 'new' | null>(null);
  const [deleting, setDeleting] = useState<PortfolioItem | null>(null);

  const move = (index: number, delta: number) => {
    const ids = items.map((i) => i.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + delta, 0, id);
    reorder.mutate(ids, { onError: (err) => appToast.fromError(err) });
  };

  const togglePublished = (item: PortfolioItem, published: boolean) =>
    save.mutate(
      { id: item.id, input: { published } },
      { onError: (err) => appToast.fromError(err) },
    );

  const full = items.length >= MAX_ITEMS;

  return (
    <Card>
      <SectionHeader
        icon={Images}
        title={t('settings.company.customerBot.portfolio.title')}
        description={t('settings.company.customerBot.portfolio.description')}
        action={
          items.length > 0 ? (
            <Button type="button" size="sm" disabled={full} onClick={() => setEditing('new')}>
              <Plus className="size-4" />
              {t('settings.company.customerBot.portfolio.add')}
            </Button>
          ) : null
        }
      />
      <CardContent className="space-y-4">
        {isLoading ? null : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl bg-muted/40 px-6 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-background shadow-sm">
              <Images className="size-6 text-muted-foreground" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium">
                {t('settings.company.customerBot.portfolio.emptyTitle')}
              </p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {t('settings.company.customerBot.portfolio.emptyText')}
              </p>
            </div>
            <Button type="button" onClick={() => setEditing('new')}>
              <Plus className="size-4" />
              {t('settings.company.customerBot.portfolio.addFirst')}
            </Button>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item, index) => (
                <PortfolioTile
                  key={item.id}
                  item={item}
                  first={index === 0}
                  last={index === items.length - 1}
                  onUp={() => move(index, -1)}
                  onDown={() => move(index, 1)}
                  onEdit={() => setEditing(item)}
                  onDelete={() => setDeleting(item)}
                  onPublished={(v) => togglePublished(item, v)}
                />
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {t('settings.company.customerBot.portfolio.counter', {
                count: items.length,
                max: MAX_ITEMS,
              })}
            </p>
          </>
        )}
      </CardContent>

      {editing ? (
        <PortfolioItemDialog
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('settings.company.customerBot.portfolio.deleteTitle')}
        description={t('settings.company.customerBot.portfolio.deleteText')}
        confirmLabel={t('settings.company.customerBot.portfolio.delete')}
        confirmVariant="destructive"
        isLoading={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => setDeleting(null),
            onError: (err) => appToast.fromError(err),
          })
        }
      />
    </Card>
  );
}

function PortfolioTile({
  item,
  first,
  last,
  onUp,
  onDown,
  onEdit,
  onDelete,
  onPublished,
}: {
  item: PortfolioItem;
  first: boolean;
  last: boolean;
  onUp: () => void;
  onDown: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onPublished: (published: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
      <button
        type="button"
        onClick={onEdit}
        className="relative grid w-full grid-cols-2 gap-0.5 bg-border/60"
        aria-label={t('settings.company.customerBot.portfolio.edit')}
      >
        <PhotoHalf src={item.beforePhoto} label={t('settings.company.customerBot.portfolio.before')} />
        <PhotoHalf src={item.afterPhoto} label={t('settings.company.customerBot.portfolio.after')} />
        {!item.published ? (
          <span className="absolute inset-0 flex items-center justify-center bg-background/60">
            <Badge variant="muted" className="gap-1">
              <EyeOff className="size-3.5" />
              {t('settings.company.customerBot.portfolio.hidden')}
            </Badge>
          </span>
        ) : null}
      </button>
      <div className="space-y-3 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {item.title || t('settings.company.customerBot.portfolio.untitled')}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {item.service?.name ?? t('settings.company.customerBot.portfolio.noService')}
          </p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={item.published} onCheckedChange={onPublished} />
            {t('settings.company.customerBot.portfolio.published')}
          </label>
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={first}
              onClick={onUp}
              aria-label={t('settings.company.customerBot.portfolio.moveUp')}
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={last}
              onClick={onDown}
              aria-label={t('settings.company.customerBot.portfolio.moveDown')}
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              onClick={onEdit}
              aria-label={t('settings.company.customerBot.portfolio.edit')}
            >
              <Pencil className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-destructive hover:text-destructive"
              onClick={onDelete}
              aria-label={t('settings.company.customerBot.portfolio.delete')}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PhotoHalf({ src, label }: { src: string; label: string }) {
  return (
    <span className="relative block aspect-square bg-muted">
      <img src={mediaUrl(src) ?? undefined} alt="" className="size-full object-cover" loading="lazy" />
      <span className="absolute left-1.5 top-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white">
        {label}
      </span>
    </span>
  );
}

function PortfolioItemDialog({
  item,
  onClose,
}: {
  item: PortfolioItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSavePortfolioItem();
  const { data: services = [] } = usePortfolioServices();
  const [before, setBefore] = useState<string | null>(item?.beforePhoto ?? null);
  const [after, setAfter] = useState<string | null>(item?.afterPhoto ?? null);
  const [title, setTitle] = useState(item?.title ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [serviceId, setServiceId] = useState(item?.serviceId ?? NO_SERVICE);
  const [published, setPublished] = useState(item?.published ?? true);
  const [uploading, setUploading] = useState<'before' | 'after' | null>(null);

  const upload = async (side: 'before' | 'after', file: File) => {
    setUploading(side);
    try {
      const url = await portfolioApi.uploadPhoto(file);
      if (side === 'before') setBefore(url);
      else setAfter(url);
    } catch (err) {
      appToast.fromError(err);
    } finally {
      setUploading(null);
    }
  };

  const submit = () => {
    if (!before || !after) return;
    save.mutate(
      {
        id: item?.id ?? null,
        input: {
          beforePhoto: before,
          afterPhoto: after,
          title: title.trim() || null,
          description: description.trim() || null,
          serviceId: serviceId === NO_SERVICE ? null : serviceId,
          published,
        },
      },
      {
        onSuccess: () => {
          appToast.success('settings.company.customerBot.portfolio.saved');
          onClose();
        },
        onError: (err) => appToast.fromError(err),
      },
    );
  };

  const serviceOptions = [
    { value: NO_SERVICE, label: t('settings.company.customerBot.portfolio.noService') },
    ...services.map((s) => ({ value: s.id, label: s.name })),
  ];
  // Bog'langan xizmat o'chirilgan (nofaol) bo'lsa ham tanlovda nomi ko'rinsin.
  if (item?.service && !services.some((s) => s.id === item.service?.id)) {
    serviceOptions.push({ value: item.service.id, label: item.service.name });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {item
              ? t('settings.company.customerBot.portfolio.editTitle')
              : t('settings.company.customerBot.portfolio.newTitle')}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {(['before', 'after'] as const).map((side) => (
              <div key={side} className="space-y-1.5">
                <p className="text-sm font-medium">
                  {side === 'before'
                    ? t('settings.company.customerBot.portfolio.before')
                    : t('settings.company.customerBot.portfolio.after')}
                </p>
                <ImageUpload
                  value={side === 'before' ? before : after}
                  square
                  isUploading={uploading === side}
                  disabled={uploading !== null && uploading !== side}
                  accept="image/png,image/jpeg,image/webp"
                  onFileSelected={(file) => void upload(side, file)}
                  onRemove={() => (side === 'before' ? setBefore(null) : setAfter(null))}
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {t('settings.company.customerBot.portfolio.photoHint')}
          </p>
          <div className="space-y-1.5">
            <label htmlFor="portfolio-title" className="text-sm font-medium">
              {t('settings.company.customerBot.portfolio.titleLabel')}
            </label>
            <Input
              id="portfolio-title"
              value={title}
              maxLength={160}
              placeholder={t('settings.company.customerBot.portfolio.titlePlaceholder')}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="portfolio-description" className="text-sm font-medium">
              {t('settings.company.customerBot.portfolio.descriptionLabel')}
            </label>
            <Textarea
              id="portfolio-description"
              value={description}
              maxLength={300}
              rows={3}
              placeholder={t('settings.company.customerBot.portfolio.descriptionPlaceholder')}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="portfolio-service" className="text-sm font-medium">
              {t('settings.company.customerBot.portfolio.serviceLabel')}
            </label>
            <SearchableSelect
              id="portfolio-service"
              value={serviceId}
              onValueChange={setServiceId}
              options={serviceOptions}
            />
            <p className="text-xs text-muted-foreground">
              {t('settings.company.customerBot.portfolio.serviceHint')}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={published} onCheckedChange={setPublished} />
            {t('settings.company.customerBot.portfolio.publishedLong')}
          </label>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={!before || !after || uploading !== null || save.isPending}
            onClick={submit}
          >
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
