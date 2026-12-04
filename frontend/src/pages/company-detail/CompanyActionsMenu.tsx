import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  Ban,
  ChevronDown,
  Download,
  FlaskConical,
  Infinity as InfinityIcon,
  Pause,
  Play,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import {
  useArchiveCompany,
  useDeleteCompany,
  useSetCompanyDemo,
  type CompanyUsage,
} from '@/modules/companies';
import { companiesApi } from '@/modules/companies/api/companies.api';
import {
  useCancelSubscription,
  useResumeSubscription,
  useSuspendSubscription,
  useUpdateSubscription,
  type CompanySubscription,
} from '@/modules/subscription';

type PendingAction = 'archive' | 'delete' | 'suspend' | 'resume' | 'cancel' | 'unlimited' | 'limited';

/** Sabab so'raladigan amallar — u jurnalga ham, korxonaga ketadigan
 *  bildirishnomaga ham tushadi. */
const REASON_ACTIONS: PendingAction[] = ['suspend', 'cancel'];

/**
 * «Amallar» — korxona holatini o'zgartiradigan hamma narsa bitta menyuda,
 * har biri izohi bilan va tasdiqlash oynasi orqali (2026-12-05). Ilgari ular
 * «Obuna» tabining pastida oddiy amallar (yuklab olish, demo) bilan bitta
 * ro'yxatda turardi va o'chirishgacha 3 ekran pastga tushish kerak edi.
 * Arxivdan qaytarish va shartnomani tiklash menyuda emas — ular holatga
 * qarab «Obuna va to'lovlar»ning asosiy tugmasi.
 */
export function CompanyActionsMenu({
  id,
  data,
  usage,
  onNeedDate,
}: {
  id: string;
  data: CompanySubscription;
  usage?: CompanyUsage;
  /** Cheksizlik bekor qilinadi, lekin qaytadigan sana yo'q — muddat tanlash. */
  onNeedDate: () => void;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();

  const update = useUpdateSubscription(id);
  const suspend = useSuspendSubscription(id);
  const resume = useResumeSubscription(id);
  const cancelSubscription = useCancelSubscription(id);
  const archiveCompany = useArchiveCompany(id);
  const deleteCompany = useDeleteCompany(id);
  const setDemo = useSetCompanyDemo(id);

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [actionReason, setActionReason] = useState('');

  const isUnlimited = data.snapshot.isUnlimited;
  const paidThroughAt = data.expiresAt ?? data.paidThroughAt;
  const isCancelled = data.status === 'cancelled';
  const isArchived = !data.isActive;
  const isEmptyCompany = usage ? !usage.hasBusinessData : false;
  const canPurge = usage?.canPurge ?? false;
  const isDemo = usage?.isDemo ?? false;
  const canDelete = isEmptyCompany || canPurge;
  const needsNameConfirm = canDelete && !isEmptyCompany;
  const live = !isCancelled && !isArchived;

  const deleteHint = isEmptyCompany
    ? t('companies.manage.delete.hintEmpty')
    : canPurge
      ? t('companies.manage.delete.hintReady')
      : (usage?.purgeBlockedReason ?? t('companies.manage.delete.hintReady'));

  const handleExport = async () => {
    try {
      const blob = await companiesApi.exportData(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${data.companyName}-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      appToast.fromError(error);
    }
  };

  const close = () => {
    setPending(null);
    setDeleteConfirmName('');
    setActionReason('');
  };

  const runPending = async () => {
    const reason = actionReason.trim() || undefined;
    if (pending === 'suspend') await suspend.mutateAsync(reason);
    if (pending === 'cancel') await cancelSubscription.mutateAsync(reason);
    if (pending === 'resume') await resume.mutateAsync(undefined);
    if (pending === 'archive') await archiveCompany.mutateAsync(undefined);
    if (pending === 'delete') {
      await deleteCompany.mutateAsync(needsNameConfirm ? deleteConfirmName : undefined);
      navigate('/companies');
      return;
    }
    if (pending === 'unlimited') await update.mutateAsync({ unlimited: true });
    if (pending === 'limited') await update.mutateAsync({ unlimited: false });
    close();
  };

  const confirmCopy = (() => {
    const action = pending ?? 'suspend';
    const ns = action === 'archive' || action === 'delete' ? 'companies' : 'subscription';
    // O'chirib bo'lmaydigan korxona: oyna sababini aytadi, tugma yopiq.
    if (action === 'delete' && !canDelete) {
      return {
        title: t('companies.manage.delete.title'),
        description: deleteHint,
        confirm: t('companies.confirm.delete.confirm'),
      };
    }
    const description =
      action === 'limited' && paidThroughAt
        ? t('subscription.confirm.limited.descriptionWithDate', { date: formatDate(paidThroughAt) })
        : t(`${ns}.confirm.${action}.description`, { name: data.companyName });
    return {
      title: t(`${ns}.confirm.${action}.title`, { name: data.companyName }),
      description,
      confirm: t(`${ns}.confirm.${action}.confirm`),
    };
  })();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            {t('companies.detail.actionsMenu')}
            <ChevronDown size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          {live && (
            <MenuRow
              icon={InfinityIcon}
              title={t(isUnlimited ? 'subscription.actions.revokeUnlimited' : 'subscription.actions.makeUnlimited')}
              hint={t(isUnlimited ? 'companies.manage.unlimited.hintOn' : 'companies.manage.unlimited.hintOff')}
              onSelect={() => {
                if (!isUnlimited) setPending('unlimited');
                else if (paidThroughAt) setPending('limited');
                else onNeedDate();
              }}
            />
          )}
          {live &&
            (data.status === 'suspended' ? (
              <MenuRow
                icon={Play}
                title={t('subscription.actions.resume')}
                hint={t('companies.manage.resume.hint')}
                onSelect={() => setPending('resume')}
              />
            ) : (
              <MenuRow
                icon={Pause}
                title={t('companies.manage.suspend.title')}
                hint={t('companies.manage.suspend.hint')}
                onSelect={() => setPending('suspend')}
              />
            ))}
          <MenuRow
            icon={Download}
            title={t('companies.actions.export')}
            hint={t('companies.manage.export.hint')}
            onSelect={handleExport}
          />
          {usage && (
            <MenuRow
              icon={FlaskConical}
              title={t(isDemo ? 'companies.actions.unmarkDemo' : 'companies.actions.markDemo')}
              hint={t(isDemo ? 'companies.demo.hint' : 'companies.manage.demo.hintOff')}
              onSelect={() => setDemo.mutate(!isDemo)}
            />
          )}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            {t('companies.manage.dangerTitle')}
          </DropdownMenuLabel>
          {live && (
            <MenuRow
              icon={Ban}
              danger
              title={t('subscription.actions.cancel')}
              hint={t('companies.manage.cancel.hint')}
              onSelect={() => setPending('cancel')}
            />
          )}
          {!isArchived && (
            <MenuRow
              icon={Archive}
              title={t('companies.actions.archive')}
              hint={t('companies.manage.archive.hint')}
              onSelect={() => setPending('archive')}
            />
          )}
          {/* O'chirish DOIM ko'rinadi: mumkin bo'lmasa oyna sababini aytadi. */}
          {usage && (
            <MenuRow
              icon={Trash2}
              danger
              title={t('companies.manage.delete.title')}
              hint={deleteHint}
              onSelect={() => setPending('delete')}
            />
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        title={confirmCopy.title}
        description={confirmCopy.description}
        onConfirm={runPending}
        confirmLabel={confirmCopy.confirm}
        confirmVariant={pending === 'delete' ? 'destructive' : 'default'}
        confirmDisabled={
          pending === 'delete' &&
          (!canDelete || (needsNameConfirm && deleteConfirmName.trim() !== data.companyName))
        }
        isLoading={
          suspend.isPending ||
          cancelSubscription.isPending ||
          resume.isPending ||
          update.isPending ||
          archiveCompany.isPending ||
          deleteCompany.isPending
        }
      >
        {pending && REASON_ACTIONS.includes(pending) && (
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">{t('subscription.confirm.reasonLabel')}</p>
            <Input
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder={t('subscription.confirm.reasonPlaceholder')}
              autoFocus
            />
          </div>
        )}
        {pending === 'delete' && canDelete && needsNameConfirm && (
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">
              {t('companies.confirm.delete.typeName', { name: data.companyName })}
            </p>
            <Input
              value={deleteConfirmName}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
              placeholder={data.companyName}
              autoFocus
            />
            <Button type="button" variant="outline" size="sm" onClick={handleExport}>
              <Download size={15} />
              {t('companies.confirm.delete.exportFirst')}
            </Button>
          </div>
        )}
      </ConfirmDialog>
    </>
  );
}

function MenuRow({
  icon: Icon,
  title,
  hint,
  danger,
  onSelect,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  danger?: boolean;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="items-start gap-2.5 py-2">
      <Icon
        className={cn('mt-0.5 size-4 shrink-0', danger ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}
      />
      <span className="min-w-0">
        <span className={cn('block text-sm font-medium', danger && 'text-red-600 dark:text-red-400')}>
          {title}
        </span>
        <span className="block text-xs leading-snug text-muted-foreground">{hint}</span>
      </span>
    </DropdownMenuItem>
  );
}
