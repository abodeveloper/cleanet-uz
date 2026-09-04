import { useMemo } from 'react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useWaiverSettings } from '@/modules/companies';
import { waiverNeedsApproval } from '@/modules/payments/utils/waiver-approval';
import { suggestThresholdWaive } from '@/modules/payments/utils/suggest-threshold-waive';
import {
  amountsMatch,
  splitLeftover,
} from '@/modules/payments/utils/leftover-math';

export type LeftoverWaiveVariant = 'order' | 'debt';

export type LeftoverPresetId = 'small' | 'all-waive' | 'all-debt';

export interface LeftoverPresetItem {
  id: LeftoverPresetId;
  title: string;
  description: string;
  active: boolean;
  tone?: 'default' | 'amber';
  waiveTarget: number;
  clearReason?: boolean;
}

export function useLeftoverWaiveUi({
  leftover,
  waiveAmount,
  variant = 'order',
}: {
  leftover: number;
  waiveAmount: string;
  variant?: LeftoverWaiveVariant;
}) {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const { autoLimit } = useWaiverSettings();

  const { waiveCap, waive, debt, exceeds } = splitLeftover(leftover, waiveAmount);
  const fieldStaff = role === 'driver' || role === 'on_site_washer';
  const needsApproval =
    variant === 'order' && waiverNeedsApproval(role, waive, autoLimit);
  const showApprovalRule =
    variant === 'order' && fieldStaff && leftover > autoLimit + 0.01;
  const needsComment =
    variant === 'order' &&
    (needsApproval ||
      (role !== 'driver' &&
        role !== 'on_site_washer' &&
        waive > autoLimit + 0.01));
  const smallWaive = suggestThresholdWaive(leftover, autoLimit);
  const showAllWaiveApproval =
    variant === 'order' && fieldStaff && waiveCap > autoLimit + 0.01;
  const showSmallPreset =
    smallWaive > 0.01 && (variant === 'debt' || fieldStaff);

  const presets = useMemo((): LeftoverPresetItem[] => {
    if (leftover <= 0.01) return [];

    const items: LeftoverPresetItem[] = [];

    if (showSmallPreset) {
      items.push({
        id: 'small',
        title: t('payment.leftover.presetSmallTitle'),
        description: t('payment.leftover.presetSplit', {
          waive: formatMoney(smallWaive),
          debt: formatMoney(leftover - smallWaive),
        }),
        active: amountsMatch(waive, smallWaive),
        waiveTarget: smallWaive,
        clearReason: true,
      });
    }

    items.push({
      id: 'all-waive',
      title: showAllWaiveApproval
        ? t('payment.leftover.presetApprovalTitle')
        : t('payment.leftover.presetAllWaiveTitle'),
      description: showAllWaiveApproval
        ? t('payment.leftover.presetApprovalDesc', {
            amount: formatMoney(waiveCap),
          })
        : t('payment.leftover.presetAllWaiveDesc', {
            amount: formatMoney(waiveCap),
          }),
      tone: showAllWaiveApproval ? 'amber' : 'default',
      active: amountsMatch(waive, waiveCap),
      waiveTarget: waiveCap,
    });

    items.push({
      id: 'all-debt',
      title: t('payment.leftover.presetAllDebtTitle'),
      description: t('payment.leftover.presetAllDebtDesc', {
        amount: formatMoney(leftover),
      }),
      active: waive <= 0.01,
      waiveTarget: 0,
      clearReason: true,
    });

    return items;
  }, [
    leftover,
    showSmallPreset,
    smallWaive,
    waive,
    waiveCap,
    showAllWaiveApproval,
    t,
  ]);

  const customActive =
    waive > 0.01 && !presets.some((preset) => preset.active);

  const hintText =
    variant === 'debt'
      ? t('payment.leftover.splitHint')
      : showApprovalRule
        ? t('payment.leftover.approvalRule', { limit: formatMoney(autoLimit) })
        : t('payment.leftover.splitHint');

  return {
    waiveCap,
    waive,
    debt,
    exceeds,
    needsApproval,
    showApprovalRule,
    needsComment,
    presets,
    customActive,
    hintText,
    autoLimit,
    visible: leftover > 0.01,
  };
}
