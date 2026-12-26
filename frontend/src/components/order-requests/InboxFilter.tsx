import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { FilterChoice, FilterSection, FilterSheet } from '@/components/common/FilterSheet';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  INBOX_CHANNELS,
  useOrderRequestAssignees,
  type InboxChannel,
  type InboxList,
} from '@/modules/order-requests';

const K = 'orderRequests.inbox';
export type InboxMode = 'list' | 'stages' | 'team';

/**
 * Hamma filtr BITTA tugma ostida (egasi tasdiqlagan maket, 2026-12-25):
 * kanal, yopilganlar, mas'ul. Telefonda pastdan chiqadigan oyna, kompyuterda
 * tugma ostidagi oynacha; ichidagisi bir xil.
 */
export function InboxFilter({
  closed,
  channel,
  owner,
  supervisor,
  canPickOwner,
  mode,
  data,
  onChange,
  onMode,
  onPick,
}: {
  closed: boolean;
  channel: InboxChannel | '';
  /** Mas'ul: xodim id si yoki `none`. */
  owner: string;
  supervisor: boolean;
  /** «Mas'ul» faqat «Hammasi» doirasida: qolganida doiraning o'zi belgilaydi. */
  canPickOwner: boolean;
  mode: InboxMode;
  data: InboxList | undefined;
  onChange: (patch: {
    view?: 'closed' | null;
    channel?: InboxChannel | null;
    owner?: string | null;
  }) => void;
  onMode: (m: InboxMode) => void;
  /** Bir nechtasini birdan boshqa xodimga berish. */
  onPick?: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const phone = useMediaQuery('(max-width: 767px)');
  const { data: people } = useOrderRequestAssignees(supervisor && open);
  const active = (closed ? 1 : 0) + (channel ? 1 : 0) + (owner ? 1 : 0);
  const count = (ch: InboxChannel | '') =>
    ch ? data?.viewChannels?.[ch] : data?.viewChannels?.total;

  const body = (
    <div className="grid gap-4">
      {supervisor && phone ? (
        <FilterSection title={t(`${K}.team.modeLabel`)}>
          {(['list', 'stages', 'team'] as const).map((m) => (
            <FilterChoice
              key={m}
              active={m === mode}
              onClick={() => {
                onMode(m);
                setOpen(false);
              }}
            >
              {t(`${K}.team.mode.${m}`)}
            </FilterChoice>
          ))}
        </FilterSection>
      ) : null}
      {mode === 'list' ? (
        <>
          <FilterSection title={t(`${K}.channelLabel`)}>
            {(['', ...INBOX_CHANNELS] as const).map((ch) => (
              <FilterChoice
                key={ch || 'all'}
                active={ch === channel}
                count={count(ch)}
                onClick={() => onChange({ channel: ch || null })}
              >
                {t(`${K}.channel.${ch || 'all'}`)}
              </FilterChoice>
            ))}
          </FilterSection>
          <FilterSection title={t(`${K}.filter.state`)}>
            <FilterChoice active={!closed} onClick={() => onChange({ view: null })}>
              {t(`${K}.filter.open`)}
            </FilterChoice>
            <FilterChoice active={closed} onClick={() => onChange({ view: 'closed' })}>
              {t(`${K}.view.closed`)}
            </FilterChoice>
          </FilterSection>
          {supervisor && canPickOwner ? (
            <FilterSection title={t(`${K}.owner.label`)}>
              <FilterChoice active={!owner} onClick={() => onChange({ owner: null })}>
                {t(`${K}.channel.all`)}
              </FilterChoice>
              {(people ?? []).map((p) => (
                <FilterChoice
                  key={p.id}
                  active={owner === p.id}
                  onClick={() => onChange({ owner: p.id })}
                >
                  {p.fullName}
                </FilterChoice>
              ))}
            </FilterSection>
          ) : null}
          {onPick ? (
            <Button
              variant="outline"
              className="min-h-10 justify-self-start"
              onClick={() => {
                setOpen(false);
                onPick();
              }}
            >
              {t(`${K}.filter.pick`)}
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );

  const button = (
    <Button
      variant="outline"
      size="icon"
      className="relative size-10 shrink-0 max-md:size-11"
      aria-label={t('common.filters.title')}
      onClick={phone ? () => setOpen(true) : undefined}
    >
      <SlidersHorizontal className="size-5" />
      {active ? (
        <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">
          {active}
        </span>
      ) : null}
    </Button>
  );

  if (phone)
    return (
      <>
        {button}
        <FilterSheet
          open={open}
          onOpenChange={setOpen}
          total={mode === 'list' ? count(channel) : undefined}
          canClear={active > 0}
          onClear={() => onChange({ view: null, channel: null, owner: null })}
        >
          {body}
        </FilterSheet>
      </>
    );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent
        align="end"
        className={cn('max-h-[70dvh] w-80 overflow-y-auto p-4')}
      >
        {body}
      </PopoverContent>
    </Popover>
  );
}
