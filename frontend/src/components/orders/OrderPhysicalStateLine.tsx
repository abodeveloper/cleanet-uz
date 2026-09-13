import { Truck, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  physicalPlaceLabelKey,
  physicalStateHintKey,
  resolveOrderPhysicalState,
  type OrderPhysicalPlace,
  type OrderPhysicalStateInput,
} from '@/modules/orders/utils/order-physical-state';
import { PHYSICAL_LOCATION_ICONS } from '@/modules/orders/utils/physical-location-icons';

const PLACE_ICON: Record<OrderPhysicalPlace, LucideIcon> = {
  warehouse: PHYSICAL_LOCATION_ICONS.warehouse_location,
  packaging_rack: PHYSICAL_LOCATION_ICONS.packaging_rack,
  released: Truck,
};

/**
 * Ikonka o'rami va joy chipi — buyurtma tafsilotidagi `INFO_TONE` bilan
 * bir xil palitra. Ranglar bir joyda: qator boshqa uslubda chizilsa
 * sahifada uchinchi «ogohlantirish» tili paydo bo'lardi.
 */
const PLACE_TONE: Record<OrderPhysicalPlace, { icon: string; chip: string }> = {
  warehouse: {
    icon: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    chip: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  },
  packaging_rack: {
    icon: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    chip: 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300',
  },
  released: {
    icon: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
    chip: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-800 dark:text-indigo-300',
  },
};

/**
 * «Buyurtma hozir qayerda» — status badge YONIDAGI ikkinchi o'q.
 *
 * Badge jarayonni aytadi («Yetkazishga tayyor»), bu qator buyurtma
 * jismonan qayerda turganini. Ikkalasi kerak: reja buyurtmani javondan
 * OLMAYDI, ya'ni «Yetkazishga tayyor» ostida ham omborda yotgan, ham
 * haydovchiga berilgan buyurtma bo'lishi mumkin. Ilgari bu qator yo'q
 * edi va foydalanuvchi badge'dan u javob bermaydigan ma'lumotni
 * o'qishga majbur bo'lardi.
 *
 * Ombordagi buyurtmada REJA holati ham shu yerda aytiladi — aynan
 * «omborda + reja bor» va «omborda + reja yo'q» farqi ko'rinmasdi.
 *
 * Uslub ATAYLAB xotirjam (oddiy karta, rang faqat ikonkada va joy
 * chipida): sahifada allaqachon qizil «shoshilinch» banneri bor, bu
 * qator ham bo'yalsa ikkitasi bir-biri bilan diqqat uchun kurashardi.
 *
 * Rol NOMLANMAYDI: sexdan kim berishi `WAREHOUSE_DISPATCH` sozlamasidan
 * keladi.
 */
export function OrderPhysicalStateLine({
  order,
  className,
}: {
  order: OrderPhysicalStateInput;
  className?: string;
}) {
  const { t } = useTranslation();
  const state = resolveOrderPhysicalState(order);

  if (!state) return null;

  const Icon = PLACE_ICON[state.place];
  const tone = PLACE_TONE[state.place];
  const hintKey = physicalStateHintKey(state);

  return (
    <div
      className={cn(
        'flex w-full items-start gap-3 rounded-xl border bg-card px-3.5 py-3 shadow-sm',
        className,
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          tone.icon,
        )}
      >
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="text-sm font-semibold leading-snug">
            {t(physicalPlaceLabelKey(state.place))}
          </span>
          {/*
            Joy — alohida CHIP. Sarlavhaga «: A» bo'lib qo'shilganda ko'z
            uni matndan ajratmasdi; buyurtma bir necha javonda turganda
            esa vergul bilan sanalgan ro'yxat o'qilmas edi.
          */}
          {state.locations.map((location) => (
            <span
              key={location}
              className={cn(
                'rounded-md border px-1.5 py-0.5 font-mono text-xs font-semibold leading-tight',
                tone.chip,
              )}
            >
              {location}
            </span>
          ))}
          {/* Joy maydoni sozlamada o'chirilgan bo'lsa — bo'sh emas, aytiladi. */}
          {state.locations.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              {t('orderDetail.physicalState.noLocation')}
            </span>
          ) : null}
        </div>
        {hintKey ? (
          <p className="text-xs leading-snug text-muted-foreground">
            {t(hintKey)}
          </p>
        ) : null}
      </div>
    </div>
  );
}
