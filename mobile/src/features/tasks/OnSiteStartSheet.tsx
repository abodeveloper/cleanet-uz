import { useEffect, useMemo, useState } from 'react';
import type { PickupLinePayload } from '@/modules/orders';
import { useOrderFormData } from '@/modules/orders';
import { useTranslation } from '~/i18n';
import { useCurrentUser } from '~/stores/auth-store';
import {
  equalPercents,
  percentSum,
  sharesSumOk,
  toSharePayload,
  type PercentMap,
} from '~/lib/team-shares';
import { PickupLinesSheet } from './PickupLinesSheet';
import { TeamPicker, TeamShares } from './OnSiteTeamSheet';

/**
 * Joyida ishni boshlash: buyum qatorlari + jamoa.
 *
 * Yordamchi tanlash aynan shu qadamda kerak — yuvish boshlangandan keyin
 * ish haqi taqsimoti allaqachon yozilgan bo'ladi, keyin tuzatish tarixga
 * qo'shimcha yozuv qoldiradi.
 */
export function OnSiteStartSheet({
  visible,
  onClose,
  onSubmit,
  loading,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: {
    lines: PickupLinePayload[];
    additionalWasherIds?: string[];
    shares?: { workerId: string; percent: number }[];
  }) => void;
  loading?: boolean;
}) {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { data: formData } = useOrderFormData();

  const [helpers, setHelpers] = useState<string[]>([]);
  const [percents, setPercents] = useState<PercentMap>({});

  useEffect(() => {
    if (!visible) return;
    setHelpers([]);
    setPercents({});
  }, [visible]);

  const options = (formData?.onSiteWashers ?? []).filter(
    (option) => option.id !== user?.id,
  );

  const teamIds = useMemo(
    () => (user?.id ? [user.id, ...helpers] : helpers),
    [user?.id, helpers],
  );

  const rows = teamIds.map((id) => ({
    workerId: id,
    isLead: id === user?.id,
    fullName:
      id === user?.id
        ? (user?.fullName ?? '—')
        : (options.find((option) => option.id === id)?.fullName ?? '—'),
  }));

  const sum = percentSum(teamIds, percents);
  const sumOk = helpers.length === 0 || sharesSumOk(sum);

  const toggle = (id: string) => {
    const next = helpers.includes(id)
      ? helpers.filter((value) => value !== id)
      : [...helpers, id];
    setHelpers(next);
    // Jamoa o'zgarganda ulush tengdan boshlanadi — yig'indi doim 100 bo'lsin.
    setPercents(
      next.length === 0
        ? {}
        : equalPercents(user?.id ? [user.id, ...next] : next),
    );
  };

  return (
    <PickupLinesSheet
      visible={visible}
      onClose={onClose}
      loading={loading}
      title={t('tasks.onSite.startDialog.title')}
      subtitle={t('tasks.onSite.startDialog.description')}
      submitLabel={t('tasks.onSite.actions.startWork')}
      submitDisabled={!sumOk}
      extra={
        options.length > 0 ? (
          <>
            <TeamPicker
              options={options}
              selection={helpers}
              onToggle={toggle}
            />
            {helpers.length > 0 ? (
              <TeamShares
                rows={rows}
                percents={percents}
                onChange={setPercents}
                onEqualize={() => setPercents(equalPercents(teamIds))}
                sum={sum}
                sumOk={sumOk}
              />
            ) : null}
          </>
        ) : null
      }
      onSubmit={(lines) =>
        onSubmit({
          lines,
          additionalWasherIds: helpers.length > 0 ? helpers : undefined,
          shares:
            helpers.length > 0 ? toSharePayload(teamIds, percents) : undefined,
        })
      }
    />
  );
}
