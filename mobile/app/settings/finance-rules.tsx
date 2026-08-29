import { Redirect } from 'expo-router';

/** Eski marshrut — endi «Ish qoidalari» ichida (web bilan bir xil). */
export default function FinanceRulesRedirect() {
  return <Redirect href="/settings/work-rules" />;
}
