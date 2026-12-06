import { useCustomerSms } from "@/modules/notifications";
import { useSmsBalance, type SmsBalanceOverview } from "@/modules/sms-balance";

/** SMS'i yo'q korxonaga bo'lim kerak emas — balansi yoki tarixi bo'lsa baribir ko'rinadi. */
export function useSmsBillingVisible(): SmsBalanceOverview | null {
  const sms = useCustomerSms(true);
  const { data } = useSmsBalance(true);
  if (!data || !sms.data) return null;
  if (sms.data.off === "not_allowed" && data.balance <= 0 && data.history.length === 0) return null;
  return data;
}
