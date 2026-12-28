import { lazy, Suspense } from "react";
import type { MapPick } from "@/components/orders/address/MapPickDialog";
import { useUpdateCustomerLocation } from "@/modules/customers";
import { useUpdateOrderServiceLocation } from "@/modules/orders/hooks/useOrders";
import type { LogisticsOrderCard } from "@/modules/operations";

// Xarita kutubxonasi og'ir: bosh sahifa uni faqat nuqta belgilanganda yuklaydi.
const MapPickDialog = lazy(() =>
  import("@/components/orders/address/MapPickDialog").then((m) => ({ default: m.MapPickDialog })),
);

/**
 * «Nuqtani belgilash». Ofis qo'ygan nuqta taxminiy (`map`), aniqini haydovchi
 * eshik oldida qo'yadi. Manzil matni o'zgarmaydi: mijoz aytgani turadi.
 */
export function PinDialog({
  order,
  onClose,
}: {
  order: LogisticsOrderCard;
  onClose: () => void;
}) {
  const onCustomer = useUpdateCustomerLocation(order.customerId ?? "");
  const onOrder = useUpdateOrderServiceLocation(order.id);
  const save = (p: MapPick) => {
    const data = {
      locationLat: p.lat,
      locationLng: p.lng,
      locationSource: "map" as const,
      ...(order.address?.trim() || !p.address ? {} : { address: p.address }),
    };
    const target = order.ownAddress || !order.customerId ? onOrder : onCustomer;
    target.mutate(data, { onSuccess: onClose });
  };
  return (
    <Suspense fallback={null}>
      <MapPickDialog initial={null} onClose={onClose} onPick={save} />
    </Suspense>
  );
}
