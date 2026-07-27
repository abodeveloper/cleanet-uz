import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../lib/api';

type PeriodKey = 'thisMonth' | 'lastMonth';

interface SourceOrder {
  orderId: string;
  orderNumber: number;
  date: string;
  kind: 'service' | 'pickup' | 'delivery' | 'operator';
  count: number;
  earned: string;
  measure?: string | null;
  unitType?: string | null;
  unitRate?: string | null;
  baseAmount?: string | null;
  percent?: number | null;
  perOrder?: string | null;
}

interface ServiceRow {
  serviceId: string;
  serviceName: string;
  itemCount: number;
  earned: string;
  measure?: string;
  unitType?: string;
  unitRate?: string | null;
  payModel?: 'per_unit' | 'percent';
  percent?: number | null;
}

interface WorkforceDetail {
  earned: string;
  baseAmount: string;
  variableAmount: string;
  penaltyAmount?: string;
  role: string;
  serviceBreakdown?: ServiceRow[];
  sourceOrders?: { totalEarned: string; orders: SourceOrder[] };
  payBreakdown?: {
    composition?: {
      earned?: string;
      baseAmount?: string;
      variableAmount?: string;
      rewashPenalty?: string;
    };
  };
}

const SOURCE_KIND: Record<SourceOrder['kind'], string> = {
  service: 'Ish',
  pickup: 'Olib kelish',
  delivery: 'Yetkazish',
  operator: 'Buyurtma komissiyasi',
};

interface ServiceRate {
  serviceId: string;
  serviceName: string;
  unitType: 'sq_meter' | 'piece' | 'kg';
  rate: number;
}

const UNIT_LABEL: Record<ServiceRate['unitType'], string> = {
  sq_meter: 'm²',
  piece: 'dona',
  kg: 'kg',
};

interface CompPlan {
  workerName?: string;
  workerRole: string;
  serviceRates?: ServiceRate[];
  resolved: {
    wageType: string;
    dailyRate: string;
    baseMonthly: string;
    payModel?: string;
    percent?: string;
    driverPickupPercent?: string;
    driverDeliveryPercent?: string;
    operatorCommissionPercent?: string;
    operatorPerOrder?: string;
  };
}

function formatMoney(v: string | number) {
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  return `${n.toLocaleString('uz-UZ')} so‘m`;
}

function formatNum(v: string | number) {
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  return n.toLocaleString('uz-UZ');
}

function unitCalc(
  measure?: string | number | null,
  unitRate?: string | number | null,
  unit?: string,
): string | null {
  const m = Number(measure);
  const r = Number(unitRate);
  if (!(m > 0) || !(r > 0)) return null;
  return `${formatNum(m)}${unit ? ` ${unit}` : ''} × ${formatNum(r)}`;
}

function percentCalc(
  base?: string | number | null,
  percent?: number | null,
  perOrder?: string | number | null,
): string | null {
  const b = Number(base) || 0;
  const p = Number(percent) || 0;
  const f = Number(perOrder) || 0;
  if (p <= 0 && f <= 0) return null;
  const parts: string[] = [];
  if (p > 0 && b > 0) parts.push(`${formatNum(b)} × ${formatNum(p)}%`);
  if (f > 0) parts.push(formatNum(f));
  return parts.join(' + ') || null;
}

function planLines(plan: CompPlan): string[] {
  const r = plan.resolved;
  const lines: string[] = [];
  if (r.wageType === 'daily') {
    lines.push(`Kunlik stavka: ${formatMoney(r.dailyRate)}`);
  } else if (Number(r.baseMonthly) > 0) {
    lines.push(`Oylik asos: ${formatMoney(r.baseMonthly)}`);
  } else {
    lines.push('Asosiy oklad belgilanmagan');
  }
  const role = plan.workerRole;
  if (role === 'washer' || role === 'packager') {
    if (r.payModel === 'percent' && Number(r.percent) > 0) {
      lines.push(`Buyurtmadan ${r.percent}%`);
    } else if (plan.serviceRates?.length) {
      lines.push('Har xizmat uchun alohida tarif');
    }
  } else if (role === 'driver') {
    if (Number(r.driverPickupPercent) > 0)
      lines.push(`Olib kelish: ${r.driverPickupPercent}%`);
    if (Number(r.driverDeliveryPercent) > 0)
      lines.push(`Yetkazish: ${r.driverDeliveryPercent}%`);
  } else if (role === 'operator') {
    if (Number(r.operatorCommissionPercent) > 0)
      lines.push(`Komissiya: ${r.operatorCommissionPercent}%`);
    if (Number(r.operatorPerOrder) > 0)
      lines.push(`Har buyurtma: ${formatMoney(r.operatorPerOrder ?? 0)}`);
  }
  return lines;
}

export default function MyPayScreen() {
  const router = useRouter();
  const [period, setPeriod] = useState<PeriodKey>('thisMonth');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workforce, setWorkforce] = useState<WorkforceDetail | null>(null);
  const [plan, setPlan] = useState<CompPlan | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wf, pl] = await Promise.all([
        api.get<WorkforceDetail>('/reports/me/workforce', {
          params: { period },
        }),
        api.get<CompPlan>('/payroll/me/plan'),
      ]);
      setWorkforce(wf.data);
      setPlan(pl.data);
    } catch {
      setError("Ma'lumot yuklanmadi.");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void load();
  }, [load]);

  const c = workforce?.payBreakdown?.composition;
  const earned = Number(c?.earned ?? workforce?.earned ?? 0);
  const base = Number(c?.baseAmount ?? workforce?.baseAmount ?? 0);
  const variable = Number(c?.variableAmount ?? workforce?.variableAmount ?? 0);
  const rewash = Number(c?.rewashPenalty ?? workforce?.penaltyAmount ?? 0);
  const lines = plan ? planLines(plan) : [];
  const serviceRates = plan?.serviceRates ?? [];
  const services = (workforce?.serviceBreakdown ?? [])
    .filter((s) => Number(s.earned) > 0)
    .sort((a, b) => Number(b.earned) - Number(a.earned));
  const orders = workforce?.sourceOrders?.orders ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>← Orqaga</Text>
        </Pressable>
        <Text style={styles.title}>Ish haqim</Text>
      </View>

      <View style={styles.periodRow}>
        {(
          [
            { key: 'thisMonth', label: 'Shu oy' },
            { key: 'lastMonth', label: "O'tgan oy" },
          ] as const
        ).map((p) => (
          <Pressable
            key={p.key}
            style={[styles.periodChip, period === p.key && styles.periodActive]}
            onPress={() => setPeriod(p.key)}
          >
            <Text
              style={[
                styles.periodText,
                period === p.key && styles.periodTextActive,
              ]}
            >
              {p.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 48 }} color="#0f766e" />
      ) : error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retry} onPress={() => void load()}>
            <Text style={styles.retryText}>Qayta yuklash</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>Shu davrda ishlab topgan</Text>
            <Text style={styles.heroValue}>{formatMoney(earned)}</Text>
            <Text style={styles.heroHint}>
              Hisob qoldig‘i emas — formula bo‘yicha hisoblangan
            </Text>
          </View>

          <View style={styles.card}>
            <Row label="Asosiy" value={formatMoney(base)} />
            <Row label="O‘zgaruvchan" value={`+ ${formatMoney(variable)}`} />
            {rewash > 0 ? (
              <Row label="Qayta yuvish" value={`− ${formatMoney(rewash)}`} />
            ) : null}
            <Row label="Jami" value={formatMoney(earned)} bold />
          </View>

          <Text style={styles.section}>Qanday hisoblanadi</Text>
          <View style={styles.card}>
            {lines.map((line) => (
              <Text key={line} style={styles.planLine}>
                • {line}
              </Text>
            ))}
          </View>

          {serviceRates.length > 0 ? (
            <>
              <Text style={styles.section}>Xizmat bo‘yicha tariflar</Text>
              <View style={styles.card}>
                {serviceRates.map((r) => (
                  <Row
                    key={r.serviceId}
                    label={r.serviceName}
                    value={`${formatMoney(r.rate)}/${UNIT_LABEL[r.unitType]}`}
                  />
                ))}
              </View>
            </>
          ) : null}

          {services.length > 0 ? (
            <>
              <Text style={styles.section}>Qaysi xizmatdan qancha haq</Text>
              <View style={styles.card}>
                {services.map((s) => (
                  <Row
                    key={s.serviceId}
                    label={`${s.serviceName} · ${s.itemCount} dona`}
                    value={formatMoney(s.earned)}
                  />
                ))}
              </View>
            </>
          ) : null}

          {orders.length > 0 ? (
            <>
              <Text style={styles.section}>Qaysi buyurtmadan haq kelgan</Text>
              <View style={styles.card}>
                {orders.map((o) => {
                  // Xizmat: faqat bitta buyum bo‘lsa ko‘paytma; aks holda jami summa.
                  const calc =
                    o.kind === 'service'
                      ? o.count === 1
                        ? unitCalc(
                            o.measure,
                            o.unitRate,
                            o.unitType ? UNIT_LABEL[o.unitType] : undefined,
                          )
                        : null
                      : percentCalc(o.baseAmount, o.percent, o.perOrder);
                  return (
                    <Row
                      key={`${o.orderId}-${o.kind}`}
                      label={`#${o.orderNumber} · ${SOURCE_KIND[o.kind]}${
                        o.kind === 'service' ? ` (${o.count} dona)` : ''
                      }`}
                      value={formatMoney(o.earned)}
                      hint={calc}
                    />
                  );
                })}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

function Row({
  label,
  value,
  hint,
  bold,
}: {
  label: string;
  value: string;
  hint?: string | null;
  bold?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, bold && styles.bold]}>{label}</Text>
      <View style={styles.rowRight}>
        <Text style={[styles.rowValue, bold && styles.bold]}>{value}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  topBar: { paddingHorizontal: 20, paddingTop: 52, paddingBottom: 8 },
  back: { color: '#0f766e', fontWeight: '600', marginBottom: 10 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f172a' },
  periodRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  periodChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  periodActive: { backgroundColor: '#0f766e', borderColor: '#0f766e' },
  periodText: { color: '#475569', fontWeight: '600', fontSize: 13 },
  periodTextActive: { color: '#fff' },
  scroll: { padding: 20, paddingBottom: 48 },
  hero: {
    backgroundColor: '#0f766e',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },
  heroLabel: {
    color: 'rgba(204,251,241,0.9)',
    fontSize: 13,
    fontWeight: '600',
  },
  heroValue: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 4 },
  heroHint: { marginTop: 10, color: 'rgba(204,251,241,0.75)', fontSize: 12 },
  section: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
    marginBottom: 20,
  },
  planLine: { color: '#0f172a', fontSize: 14, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  rowLabel: { color: '#64748b', flex: 1, fontSize: 13 },
  rowRight: { alignItems: 'flex-end', maxWidth: '55%' },
  rowValue: { color: '#0f172a', fontWeight: '600' },
  rowHint: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  bold: { fontWeight: '800', color: '#0f172a' },
  errorBox: { padding: 24, alignItems: 'center', gap: 12 },
  errorText: { color: '#b91c1c', textAlign: 'center' },
  retry: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#0f766e',
    borderRadius: 10,
  },
  retryText: { color: '#fff', fontWeight: '600' },
});
