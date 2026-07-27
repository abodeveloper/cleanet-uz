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

const TX_LABEL: Record<string, string> = {
  accrual: 'Ish haqi yopildi',
  bonus: 'Mukofot',
  penalty: 'Jarima',
  advance: 'Avans',
  settlement: 'Hisob-kitob',
  reimbursement: 'Xarajat qoplanishi',
  expense_due: 'Xodim to‘lagan xarajat',
};

const CREDIT_KINDS = ['accrual', 'expense_due', 'bonus'];

interface AccountDetail {
  accrued: string;
  reimbursable: string;
  paid: string;
  balance: string;
  unreimbursedExpenses?: {
    id: string;
    amount: string;
    category: string;
    note: string | null;
    spentAt: string;
  }[];
  transactions: {
    id: string;
    kind: string;
    amount: string;
    date: string;
    note: string | null;
    periodFrom?: string | null;
    periodTo?: string | null;
    baseAmount?: string | null;
    variableAmount?: string | null;
    bonusAmount?: string | null;
    penaltyAmount?: string | null;
    rewashCount?: string | null;
  }[];
}

function formatMoney(v: string | number) {
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  return `${n.toLocaleString('uz-UZ')} so‘m`;
}

export default function MyAccountScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountDetail | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const acc = await api.get<AccountDetail>('/payroll/me/account');
      setAccount(acc.data);
    } catch {
      setError("Ma'lumot yuklanmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const balance = Number(account?.balance ?? 0);
  const balanceZero = Math.abs(balance) < 0.01;
  const balanceHint = balanceZero
    ? "Hozircha to‘lov qoldig‘i yo‘q"
    : balance > 0
      ? 'Korxona sizga qarzdor'
      : 'Sizga ortiqcha berilgan';
  const closed = (account?.transactions ?? []).filter(
    (tx) => tx.kind === 'accrual',
  );
  const unreimbursed = account?.unreimbursedExpenses ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>← Orqaga</Text>
        </Pressable>
        <Text style={styles.title}>Mening hisobim</Text>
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
            <Text style={styles.heroLabel}>Hozir to‘lanishi kerak</Text>
            <Text style={styles.heroValue}>
              {formatMoney(Math.abs(balance))}
            </Text>
            <Text style={styles.heroHint}>{balanceHint}</Text>
          </View>

          <View style={styles.card}>
            <Row label="Hisoblangan" value={formatMoney(account?.accrued ?? 0)} />
            <Row label="Berilgan" value={formatMoney(account?.paid ?? 0)} />
            <Row
              label="Qoplab beriladigan"
              value={formatMoney(account?.reimbursable ?? 0)}
            />
          </View>

          {unreimbursed.length > 0 ? (
            <>
              <Text style={styles.section}>
                Qoplab berilishi kutilayotgan xarajatlar
              </Text>
              <View style={styles.card}>
                {unreimbursed.map((e) => (
                  <Row
                    key={e.id}
                    label={`${e.category}${e.note ? ` · ${e.note}` : ''}`}
                    value={formatMoney(e.amount)}
                  />
                ))}
              </View>
            </>
          ) : null}

          <Text style={styles.section}>Yopilgan davrlar</Text>
          {closed.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.empty}>Hali yopilgan davr yo‘q</Text>
            </View>
          ) : (
            closed.slice(0, 12).map((tx) => (
              <View key={tx.id} style={styles.card}>
                <View style={styles.row}>
                  <Text style={[styles.rowLabel, styles.bold]}>
                    {tx.periodFrom && tx.periodTo
                      ? `${String(tx.periodFrom).slice(0, 10)} — ${String(tx.periodTo).slice(0, 10)}`
                      : 'Ish haqi yopildi'}
                  </Text>
                  <Text style={styles.rowValueGreen}>
                    +{formatMoney(tx.amount)}
                  </Text>
                </View>
                <Row
                  label="Asosiy oylik"
                  value={formatMoney(tx.baseAmount ?? 0)}
                />
                <Row
                  label="Ish bo‘yicha"
                  value={`+ ${formatMoney(tx.variableAmount ?? 0)}`}
                />
                {Number(tx.bonusAmount) > 0 ? (
                  <Row
                    label="Mukofot"
                    value={`+ ${formatMoney(tx.bonusAmount!)}`}
                  />
                ) : null}
                {Number(tx.penaltyAmount) > 0 ? (
                  <Row
                    label="Jarima"
                    value={`− ${formatMoney(tx.penaltyAmount!)}`}
                  />
                ) : null}
                <Row label="Jami hisobga" value={formatMoney(tx.amount)} />
              </View>
            ))
          )}

          <Text style={styles.section}>Jurnal (oxirgi)</Text>
          <View style={styles.card}>
            {(account?.transactions ?? []).slice(0, 15).map((tx) => (
              <View key={tx.id} style={styles.row}>
                <Text style={styles.rowLabel}>
                  {TX_LABEL[tx.kind] ?? tx.kind}
                  {'\n'}
                  <Text style={styles.muted}>
                    {String(tx.date).slice(0, 10)}
                    {tx.note ? ` · ${tx.note}` : ''}
                  </Text>
                </Text>
                <Text
                  style={
                    CREDIT_KINDS.includes(tx.kind)
                      ? styles.rowValueGreen
                      : styles.rowValueRed
                  }
                >
                  {CREDIT_KINDS.includes(tx.kind) ? '+' : '−'}
                  {formatMoney(tx.amount)}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  topBar: { paddingHorizontal: 20, paddingTop: 52, paddingBottom: 8 },
  back: { color: '#0f766e', fontWeight: '600', marginBottom: 10 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f172a' },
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  rowLabel: { color: '#64748b', flex: 1, fontSize: 13 },
  rowValue: { color: '#0f172a', fontWeight: '600' },
  rowValueGreen: { color: '#059669', fontWeight: '700' },
  rowValueRed: { color: '#dc2626', fontWeight: '700' },
  bold: { fontWeight: '700', color: '#0f172a' },
  muted: { color: '#94a3b8', fontSize: 11 },
  empty: { color: '#94a3b8', textAlign: 'center', paddingVertical: 8 },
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
