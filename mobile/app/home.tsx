import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../stores/auth-store';
import { AiAssistantFab } from '../components/AiAssistantFab';

const roleLabels: Record<string, string> = {
  driver: 'Haydovchi',
  washer: 'Yuvuvchi',
  packager: 'Qadoqlovchi',
  operator: 'Operator',
  cashier: 'Hisobchi',
  company_admin: 'Admin',
};

export default function HomeScreen() {
  const router = useRouter();
  const { user, logout } = useAuthStore();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Salom, {user?.fullName}</Text>
      <Text style={styles.role}>
        {user ? (roleLabels[user.role] ?? user.role) : ''}
      </Text>

      <Pressable
        style={styles.card}
        onPress={() => router.push('/scanner')}
      >
        <Text style={styles.cardTitle}>Qisqa ID skaner</Text>
        <Text style={styles.cardDesc}>
          Buyumni qidirish va holatini yangilash (masalan: 1055-1)
        </Text>
      </Pressable>

      <Pressable
        style={[styles.card, styles.cardGap]}
        onPress={() => router.push('/my-pay')}
      >
        <Text style={styles.cardTitle}>Ish haqim</Text>
        <Text style={styles.cardDesc}>
          Tariflar va davrda ishlab topgan summa
        </Text>
      </Pressable>

      <Pressable
        style={[styles.card, styles.cardGap]}
        onPress={() => router.push('/my-account')}
      >
        <Text style={styles.cardTitle}>Mening hisobim</Text>
        <Text style={styles.cardDesc}>
          Qoldiq, yopilgan davrlar va jurnal
        </Text>
      </Pressable>

      <Pressable
        style={[styles.card, styles.cardGap]}
        onPress={() => router.push('/my-stats')}
      >
        <Text style={styles.cardTitle}>Ish statistikasi</Text>
        <Text style={styles.cardDesc}>Kunlik m², KPI va unumdorlik</Text>
      </Pressable>

      <Pressable
        style={[styles.card, styles.cardGap]}
        onPress={() => router.push('/settings')}
      >
        <Text style={styles.cardTitle}>Sozlamalar</Text>
        <Text style={styles.cardDesc}>
          Profil va parolni o&apos;zgartirish
        </Text>
      </Pressable>

      <Pressable
        style={styles.logout}
        onPress={async () => {
          await logout();
          router.replace('/login');
        }}
      >
        <Text style={styles.logoutText}>Chiqish</Text>
      </Pressable>

      <AiAssistantFab />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: '#f8fafc' },
  title: { fontSize: 24, fontWeight: '700', marginTop: 48 },
  role: { color: '#64748b', marginBottom: 32 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardGap: { marginTop: 12 },
  cardTitle: { fontSize: 18, fontWeight: '600', color: '#0f766e' },
  cardDesc: { marginTop: 8, color: '#64748b' },
  logout: { marginTop: 'auto', padding: 16, alignItems: 'center' },
  logoutText: { color: '#ef4444', fontWeight: '600' },
});
