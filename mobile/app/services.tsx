import {
  DEFAULT_RATE_EFFECTIVE,
  isNumberReduced,
  rateEffectiveValue,
  type RateEffectiveState,
} from '@/modules/payroll';
import {
  RateEffectivePicker,
  useRateChangeToast,
} from '~/components/payroll/RateEffectivePicker';
import { Trash2, Wrench } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Service } from '@/modules/services';
import {
  FULFILLMENT_SCOPE_OPTIONS,
  useCreateService,
  useDeleteService,
  useUpdateService,
} from '@/modules/services';
import { queryKeys } from '~/api';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmSheet,
  Fab,
  FilterBar,
  InfiniteList,
  NumberField,
  ScreenHeader,
  SearchField,
  Select,
  Sheet,
  StatRow,
  Switch,
  Text,
  TextField,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';

interface ServiceFilters extends Record<string, string> {
  isActive: string;
  fulfillmentScope: string;
}

const SERVICE_DEFAULTS: ServiceFilters = {
  isActive: '',
  fulfillmentScope: '',
};

/** Xizmatlar katalogi — narx va xodim tariflari (faqat rahbar). */
export default function ServicesScreen() {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<Service | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const filters = useListFilters<ServiceFilters>(SERVICE_DEFAULTS, {
    sort: { defaultSortBy: 'name', defaultSortOrder: 'asc' },
  });

  const list = useInfiniteList<Service>(queryKeys.services.all, '/services', {
    params: filters.params,
  });

  return (
    <>
      <ScreenHeader
        title={t('servicesPage.title')}
        subtitle={t('servicesPage.description')}
      />

      <View className="gap-2.5 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
        />
        <FilterBar
          sort={
            filters.sort
              ? {
                  sortBy: filters.sort.sortBy,
                  sortOrder: filters.sort.sortOrder,
                  onChange: filters.sort.setSort,
                  options: [
                    { value: 'name', label: t('common.fields.name') },
                    {
                      value: 'pricePerUnit',
                      label: t('servicesPage.fields.price'),
                    },
                    { value: 'unitType', label: t('servicesPage.fields.unitType') },
                    {
                      value: 'fulfillmentScope',
                      label: t('servicesPage.fields.fulfillmentScope'),
                    },
                    { value: 'isActive', label: t('common.fields.status') },
                    { value: 'createdAt', label: t('common.fields.createdAt') },
                  ],
                }
              : undefined
          }
          groups={[
            {
              key: 'isActive',
              label: t('common.fields.status'),
              value: filters.filters.isActive,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                { value: 'true', label: t('common.status.active') },
                { value: 'false', label: t('common.status.inactive') },
              ],
            },
            {
              key: 'fulfillmentScope',
              label: t('servicesPage.filters.fulfillmentScope'),
              value: filters.filters.fulfillmentScope,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...FULFILLMENT_SCOPE_OPTIONS.map((o) => ({
                  value: o.value,
                  label: t(o.labelKey),
                })),
              ],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as keyof ServiceFilters, value)
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<Service>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(service) => service.id}
          renderItem={(service) => (
            <ServiceCard service={service} onEdit={() => setEditing(service)} />
          )}
          hasFab
          emptyIcon={Wrench}
          emptyTitle={t('servicesPage.empty.title')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>

      <ServiceSheet
        service={editing}
        visible={createOpen || editing !== null}
        onClose={() => {
          setCreateOpen(false);
          setEditing(null);
        }}
      />

      <Fab
        accessibilityLabel={t('servicesPage.actions.new')}
        onPress={() => setCreateOpen(true)}
      />
    </>
  );
}

function ServiceCard({
  service,
  onEdit,
}: {
  service: Service;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();

  return (
    <Card onPress={onEdit}>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text variant="subheading" numberOfLines={1}>
            {service.name}
          </Text>
          <Text variant="caption" tone="muted">
            {formatMoney(service.pricePerUnit)} /{' '}
            {labels.serviceUnits[service.unitType] ?? service.unitType}
            {service.fulfillmentScope === 'both' &&
            service.onSitePricePerUnit != null
              ? ` · ${t('servicesPage.fields.onSitePriceShort', {
                  price: formatMoney(service.onSitePricePerUnit),
                })}`
              : null}
            {' · '}
            {t(`servicesPage.scopes.${service.fulfillmentScope ?? 'both'}`)}
          </Text>
        </View>
        <Badge
          label={
            service.isActive
              ? t('common.status.active')
              : t('common.status.inactive')
          }
          tone={service.isActive ? 'success' : 'neutral'}
        />
      </View>

      <View className="mt-2">
        {Number(service.washerRate) > 0 ? (
          <StatRow
            label={t('roles.washer')}
            value={formatMoney(service.washerRate)}
          />
        ) : null}
        {Number(service.packagerRate) > 0 ? (
          <StatRow
            label={t('roles.packager')}
            value={formatMoney(service.packagerRate)}
          />
        ) : null}
      </View>
    </Card>
  );
}

function ServiceSheet({
  service,
  visible,
  onClose,
}: {
  service: Service | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const create = useCreateService();
  const update = useUpdateService(service?.id ?? '');
  const remove = useDeleteService();

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [onSitePrice, setOnSitePrice] = useState('');
  const [unitType, setUnitType] = useState<Service['unitType']>('sq_meter');
  const [fulfillmentScope, setFulfillmentScope] =
    useState<Service['fulfillmentScope']>('both');
  const [washerRate, setWasherRate] = useState('');
  const [packagerRate, setPackagerRate] = useState('');
  const [onSiteWasherRate, setOnSiteWasherRate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Xodim tarifi o'zgarsa — QACHONDAN amal qiladi (web bilan bir xil).
  const [effective, setEffective] = useState<RateEffectiveState>(
    DEFAULT_RATE_EFFECTIVE,
  );
  const rateToast = useRateChangeToast();

  // Varaq ekrandan o'chmaydi, shuning uchun maydonlar har ochilishda
  // qaytadan to'ldiriladi — aks holda oldingi xizmatning qiymati qoladi.
  useEffect(() => {
    if (!visible) return;
    setName(service?.name ?? '');
    setPrice(service?.pricePerUnit ?? '');
    setOnSitePrice(service?.onSitePricePerUnit ?? '');
    setUnitType(service?.unitType ?? 'sq_meter');
    setFulfillmentScope(service?.fulfillmentScope ?? 'both');
    setWasherRate(rateValue(service?.washerRate));
    setPackagerRate(rateValue(service?.packagerRate));
    setOnSiteWasherRate(rateValue(service?.onSiteWasherRate));
    setIsActive(service?.isActive ?? true);
    setEffective(DEFAULT_RATE_EFFECTIVE);
  }, [visible, service]);

  const savedRates = [
    service?.washerRate,
    service?.packagerRate,
    service?.onSiteWasherRate,
  ].map((v) => Number(v) || 0);
  const nextRates = [washerRate, packagerRate, onSiteWasherRate].map(
    (v) => toNumberValue(v || '0') ?? 0,
  );
  const rateChanged =
    !!service && nextRates.some((v, i) => v !== savedRates[i]);
  const rateReduced =
    !!service && nextRates.some((v, i) => isNumberReduced(savedRates[i], v));

  const unitLabel = labels.serviceUnits[unitType] ?? unitType;
  const showWorkshopRates = fulfillmentScope !== 'on_site';
  const showOnSiteRate = fulfillmentScope !== 'workshop';
  const bothScopes = fulfillmentScope === 'both';

  return (
    <>
      <Sheet
        visible={visible}
        onClose={onClose}
        title={
          service ? t('servicesPage.edit.title') : t('servicesPage.actions.new')
        }
        scrollable
      >
        <Card className="gap-3">
          <CardHeader title={t('servicesPage.sections.basics')} />
          <TextField
            label={t('servicesPage.fields.name')}
            value={name}
            onChangeText={setName}
            required
          />
          <Select
            label={t('servicesPage.fields.unitType')}
            value={unitType}
            onChange={(value) => setUnitType(value as Service['unitType'])}
            options={['sq_meter', 'piece', 'kg'].map((value) => ({
              value,
              label: labels.serviceUnits[value] ?? value,
            }))}
          />
          {service ? (
            <View className="flex-row items-center justify-between py-1">
              <Text variant="body">{t('common.status.active')}</Text>
              <Switch value={isActive} onValueChange={setIsActive} />
            </View>
          ) : null}
        </Card>

        <Card className="gap-3">
          <CardHeader
            title={t('servicesPage.fields.fulfillmentScope')}
            subtitle={t('servicesPage.fields.fulfillmentScopeHint')}
          />
          <Select
            label={t('servicesPage.fields.fulfillmentScope')}
            value={fulfillmentScope}
            onChange={(value) =>
              setFulfillmentScope(value as Service['fulfillmentScope'])
            }
            options={FULFILLMENT_SCOPE_OPTIONS.map((o) => ({
              value: o.value,
              label: t(o.labelKey),
            }))}
          />
        </Card>

        {/* Narx doiradan KEYIN: «ikkalasi» da sexda va joyida alohida (web
            `PriceSection` bilan bir xil). Bo'sh joyida narxi = sex narxi. */}
        <Card className="gap-3">
          <CardHeader
            title={t('servicesPage.sections.price')}
            subtitle={
              bothScopes ? t('servicesPage.fields.priceBothHint') : undefined
            }
          />
          <NumberField
            label={t(
              bothScopes
                ? 'servicesPage.fields.workshopPrice'
                : 'servicesPage.fields.price',
            )}
            value={price}
            onChangeValue={setPrice}
            hint={`so'm/${unitLabel}`}
            required
          />
          {bothScopes ? (
            <NumberField
              label={t('servicesPage.fields.onSitePrice')}
              value={onSitePrice}
              onChangeValue={setOnSitePrice}
              hint={t('servicesPage.fields.onSitePriceHint')}
            />
          ) : null}
        </Card>

        <Card className="gap-3">
          <CardHeader
            title={t('servicesPage.fields.workerRates')}
            subtitle={t('servicesPage.fields.workerRatesHint', {
              unit: unitLabel,
            })}
          />
          {showWorkshopRates ? (
            <>
              <NumberField
                label={t('payrollSettings.washer')}
                value={washerRate}
                onChangeValue={setWasherRate}
                hint={`so'm/${unitLabel}`}
              />
              <NumberField
                label={t('payrollSettings.packager')}
                value={packagerRate}
                onChangeValue={setPackagerRate}
                hint={`so'm/${unitLabel}`}
              />
            </>
          ) : null}
          {showOnSiteRate ? (
            <NumberField
              label={t('roles.on_site_washer')}
              value={onSiteWasherRate}
              onChangeValue={setOnSiteWasherRate}
              hint={`so'm/${unitLabel}`}
            />
          ) : null}
          {rateChanged ? (
            <RateEffectivePicker
              value={effective}
              onChange={setEffective}
              reduction={rateReduced}
            />
          ) : null}
        </Card>

        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={create.isPending || update.isPending}
          disabled={!name.trim() || (toNumberValue(price) ?? 0) <= 0}
          onPress={() => {
            const payload = {
              name: name.trim(),
              pricePerUnit: price,
              onSitePricePerUnit: onSitePrice,
              unitType,
              fulfillmentScope,
              washerRate: washerRate || '0',
              packagerRate: packagerRate || '0',
              onSiteWasherRate: onSiteWasherRate || '0',
            };
            if (service) {
              update.mutate(
                {
                  ...payload,
                  isActive: isActive ? 'true' : 'false',
                  rateEffectiveFrom: rateEffectiveValue(effective),
                },
                {
                  onSuccess: (res) => {
                    rateToast(res.rateChange);
                    onClose();
                  },
                },
              );
            } else {
              create.mutate(payload, { onSuccess: onClose });
            }
          }}
        />

        {service ? (
          <Button
            label={t('servicesPage.delete.title')}
            icon={Trash2}
            variant="ghost"
            fullWidth
            onPress={() => setConfirmDelete(true)}
          />
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('servicesPage.delete.title')}
        description={t('servicesPage.delete.description', {
          name: service?.name ?? '',
        })}
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          service &&
          remove.mutate(service.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              onClose();
            },
          })
        }
      />
    </>
  );
}

/** «0» stavka forma uchun bo'sh maydon — web ham shunday ko'rsatadi. */
function rateValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return Number(value) > 0 ? String(value) : '';
}
