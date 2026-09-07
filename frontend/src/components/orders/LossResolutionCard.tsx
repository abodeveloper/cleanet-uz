import { useState } from "react";
import { Link } from "react-router-dom";
import { PackageX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFormatDate, useTranslation } from "@/i18n";
import { RecordAdjustmentDialog } from "@/components/finance/RecordAdjustmentDialog";
import { formatMoney } from "@/lib/number-format";

interface Props {
  shortId: string;
  lostReason?: string | null;
  lostFromStatus?: string | null;
  lostAt?: string | null;
  statusLabel: string;
  resolution: {
    compensatedAmount: string;
    penaltyAmount: string;
    netLoss: string;
    unresolved: boolean;
  };
  /** Buyum narxi — tovon uchun taklif qilinadigan boshlang'ich summa. */
  suggestedAmount?: string | null;
  itemId: string;
  /**
   * Shu buyum ustida ishlagan xodimlar — jarima uchun NOMZODLAR.
   * Aybdorni tizim tanlamaydi (u ko'pincha darrov ma'lum emas), lekin
   * qidirishni shu ro'yxatdan boshlash mantiqiy.
   */
  team?: { workerId: string; workerName: string; role: string }[];
}

/**
 * Yo'qolgan buyum: nima bo'ldi va MOLIYAVIY yechim qabul qilinganmi.
 *
 * Tovon ham, jarima ham ATAYLAB avtomatik emas — tovon summasi mijoz bilan
 * kelishiladi, aybdor esa ko'pincha darrov ma'lum bo'lmaydi. Agar tizim
 * ularni yo'qotish oynasida majburiy qilsa, xodim o'ylamay raqam yozib
 * o'tib ketardi va hisobot soxta bo'lardi.
 *
 * Shuning uchun bu yerda faqat HOLAT ko'rsatiladi va tugmalar tayyor
 * formani ochadi — qaror odamniki, lekin u UNUTILMAYDI.
 */
export function LossResolutionCard({
  shortId,
  lostReason,
  lostFromStatus,
  lostAt,
  statusLabel,
  resolution,
  suggestedAmount,
  itemId,
  team = [],
}: Props) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [penaltyFor, setPenaltyFor] = useState<{
    workerId: string;
    workerName: string;
    role: string;
  } | null>(null);

  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <PackageX className="size-4 text-destructive" />
        <p className="text-sm font-semibold">{t("itemDetail.loss.title")}</p>
        {resolution.unresolved ? (
          <Badge variant="warning">{t("itemDetail.loss.unresolved")}</Badge>
        ) : null}
      </div>

      <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {lostReason ? (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted-foreground">
              {t("itemDetail.loss.reason")}
            </dt>
            <dd>{lostReason}</dd>
          </div>
        ) : null}
        {lostFromStatus ? (
          <div>
            <dt className="text-xs text-muted-foreground">
              {t("itemDetail.loss.lastStage")}
            </dt>
            <dd>{statusLabel}</dd>
          </div>
        ) : null}
        {lostAt ? (
          <div>
            <dt className="text-xs text-muted-foreground">
              {t("itemDetail.loss.at")}
            </dt>
            <dd>{formatDateTime(lostAt)}</dd>
          </div>
        ) : null}
      </dl>

      <div className="mt-3 grid gap-2 border-t border-destructive/20 pt-3 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">
            {t("itemDetail.loss.compensated")}
          </p>
          <p className="font-medium tabular-nums">
            {formatMoney(resolution.compensatedAmount)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">
            {t("itemDetail.loss.penalty")}
          </p>
          <p className="font-medium tabular-nums">
            {formatMoney(resolution.penaltyAmount)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">
            {t("itemDetail.loss.netLoss")}
          </p>
          <p className="font-semibold tabular-nums text-destructive">
            {formatMoney(resolution.netLoss)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <Link
            to={`/finance/expenses?new=1&category=compensation&orderItemId=${itemId}&amount=${suggestedAmount ?? ""}&note=${encodeURIComponent(
              t("itemDetail.loss.expenseNote", { shortId }),
            )}`}
          >
            {t("itemDetail.loss.writeCompensation")}
          </Link>
        </Button>
        {team.map((member) => (
          <Button
            key={member.workerId}
            size="sm"
            variant="outline"
            onClick={() => setPenaltyFor(member)}
          >
            {t("itemDetail.loss.addPenaltyFor", { name: member.workerName })}
          </Button>
        ))}
      </div>

      {penaltyFor ? (
        <RecordAdjustmentDialog
          open
          onOpenChange={(open) => {
            if (!open) setPenaltyFor(null);
          }}
          workerId={penaltyFor.workerId}
          workerName={penaltyFor.workerName}
          workerRole={penaltyFor.role}
          orderItemId={itemId}
          defaultPenaltyType="lost_item"
        />
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">
        {t("itemDetail.loss.hint")}
      </p>
    </div>
  );
}
