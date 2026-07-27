import { useCallback, useEffect, useMemo, useState } from 'react';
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

interface DailyPoint {
  day: string;
  count: number;
  measureSqm?: number;
  measureKg?: number;
  measurePiece?: number;
}

interface WorkforceDetail {
  workCount: string;
  totalMeasure: string;
  rewashRate: string;
  pickupCount: number;
  deliveryCount: number;
  activeDays: number;
  avgPerDay: string;
  role: string;
  dailyTrend: DailyPoint[];
  scorecard?: {
    kind: string;
    measureSqm?: string;
    measureKg?: string;
  };
}

export default function MyStatsScreen() {
  const router = useRouter();
  const [period, setPeriod] = useState<PeriodKey>('thisMonth');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workforce, setWorkforce] = useState<WorkforceDetail | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const wf = await api.get<WorkforceDetail>('/reports/me/workforce', {
        params: { period },
      });
      setWorkforce(wf.data);
    } catch {
      setError("Ma'lumot yuklanmadi.");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void load();
  }, [load]);

  const isDriver = workforce?.role === 'driver';
  const isProduction =
    workforce?.role === 'washer' || workforce?.role === 'packager';
  const measureSqm = Number(
    workforce?.scorecard?.measureSqm ?? workforce?.totalMeasure ?? 0,
  );
  const measureKg = Number(workforce?.scorecard?.measureKg ?? 0);

  const recentDays = useMemo(() => {
    const days = (workforce?.dailyTrend ?? []).filter(
      (d) =>
        d.count > 0 || Number(d.measureSqm) > 0 || Number(d.measureKg) > 0,
    );
    return [...days].reverse().slice(0, 14);
  }, [workforce?.dailyTrend]);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>← Orqaga</Text>
        </Pressable>
        <Text style={styles.title}>Ish statistikasi</Text>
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
          <View style={styles.statsRow}>
            {isDriver ? (
              <>
                <Stat
                  label="Olib kelish"
                  value={String(workforce?.pickupCount ?? 0)}
                />
                <Stat
                  label="Yetkazish"
                  value={String(workforce?.deliveryCount ?? 0)}
                />
                <Stat
                  label="Faol kun"
                  value={String(workforce?.activeDays ?? 0)}
                />
              </>
            ) : isProduction ? (
              <>
                <Stat label="Ish soni" value={workforce?.workCount ?? '0'} />
                <Stat
                  label="m²"
                  value={measureSqm.toLocaleString(undefined, {
                    maximumFractionDigits: 1,
                  })}
                />
                <Stat
                  label="kg"
                  value={measureKg.toLocaleString(undefined, {
                    maximumFractionDigits: 1,
                  })}
                />
              </>
            ) : (
              <>
                <Stat
                  label="Faol kun"
                  value={String(workforce?.activeDays ?? 0)}
                />
                <Stat label="Ish soni" value={workforce?.workCount ?? '0'} />
              </>
            )}
          </View>

          {isProduction ? (
            <View style={styles.card}>
              <Row
                label="Qayta yuvish %"
                value={`${workforce?.rewashRate ?? 0}%`}
              />
              <Row
                label="O‘rtacha / kun"
                value={String(workforce?.avgPerDay ?? 0)}
              />
              <Row
                label="Faol kunlar"
                value={String(workforce?.activeDays ?? 0)}
              />
            </View>
          ) : null}

          {isProduction && recentDays.length > 0 ? (
            <>
              <Text style={styles.section}>Kunlik (oxirgi)</Text>
              <View style={styles.card}>
                {recentDays.map((d) => (
                  <View key={d.day} style={styles.dayRow}>
                    <Text style={styles.dayDate}>{d.day.slice(5)}</Text>
                    <Text style={styles.dayVal}>{d.count} ta</Text>
                    <Text style={styles.dayVal}>
                      {Number(d.measureSqm ?? 0) > 0
                        ? `${Number(d.measureSqm).toFixed(1)} m²`
                        : '—'}
                    </Text>
                    <Text style={styles.dayVal}>
                      {Number(d.measureKg ?? 0) > 0
                        ? `${Number(d.measureKg).toFixed(1)} kg`
                        : '—'}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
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
  section: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  stat: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statValue: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  statLabel: { marginTop: 4, fontSize: 12, color: '#64748b' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
    marginBottom: 20,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  dayDate: { width: 48, color: '#64748b', fontWeight: '600' },
  dayVal: { flex: 1, textAlign: 'right', color: '#0f172a', fontSize: 13 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: { color: '#64748b', flex: 1, fontSize: 13 },
  rowValue: { color: '#0f172a', fontWeight: '600' },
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
