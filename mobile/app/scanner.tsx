import { useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { api, mediaUrl } from '../lib/api';
import { useAuthStore } from '../stores/auth-store';
import { isValidShortId, NumPad } from '../components/NumPad';
import { ORDER_STATUS_LABELS } from '../lib/constants';

interface LookupResult {
  shortId: string;
  itemStatus: string;
  customerFullName: string;
  orderNumber: number;
  serviceName: string;
  nextStatus: string | null;
}

export default function ScannerScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [shortId, setShortId] = useState('');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [rackNumber, setRackNumber] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const lookup = async () => {
    if (!isValidShortId(shortId)) {
      Alert.alert('Xatolik', "Format noto'g'ri. Masalan: 1055-1");
      return;
    }

    try {
      const { data } = await api.post<LookupResult>('/orders/lookup/short-id', {
        shortId,
      });
      setResult(data);
      setRackNumber('');
      setEvidenceUrl(null);
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? 'Topilmadi';
      Alert.alert('Xatolik', String(message));
      setResult(null);
    }
  };

  const pickEvidence = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Ruxsat kerak', 'Kameradan foydalanish uchun ruxsat bering');
      return;
    }

    const photo = await ImagePicker.launchCameraAsync({
      quality: 0.7,
      allowsEditing: true,
    });

    if (photo.canceled || !photo.assets[0]) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', {
        uri: photo.assets[0].uri,
        name: 'evidence.jpg',
        type: 'image/jpeg',
      } as unknown as Blob);

      const { data } = await api.post<{ url: string }>(
        '/uploads/evidence',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      setEvidenceUrl(data.url);
    } catch {
      Alert.alert('Xatolik', 'Rasm yuklanmadi');
    } finally {
      setUploading(false);
    }
  };

  const confirmAndUpdate = async () => {
    if (!result || !user) return;

    if (!result.nextStatus) {
      Alert.alert('Xatolik', 'Bu buyum uchun keyingi holat mavjud emas');
      return;
    }

    if (user.role === 'packager' && !rackNumber.trim()) {
      Alert.alert('Xatolik', 'Javon raqamini kiriting');
      return;
    }

    Alert.alert(
      'Tasdiqlash',
      `Mijoz: ${result.customerFullName}\nXizmat: ${result.serviceName}\nYangi holat: ${ORDER_STATUS_LABELS[result.nextStatus] ?? result.nextStatus}`,
      [
        { text: 'Bekor qilish', style: 'cancel' },
        {
          text: 'Tasdiqlash',
          onPress: async () => {
            try {
              await api.post('/orders/items/short-id/status', {
                shortId,
                status: result.nextStatus,
                rackNumber: rackNumber || undefined,
                evidenceUrl: evidenceUrl || undefined,
              });
              Alert.alert('Muvaffaqiyat', 'Holat yangilandi');
              setResult(null);
              setShortId('');
              setRackNumber('');
              setEvidenceUrl(null);
            } catch (err: unknown) {
              const message =
                (err as { response?: { data?: { message?: string } } })
                  ?.response?.data?.message ?? "Yangilab bo'lmadi";
              Alert.alert('Xatolik', String(message));
            }
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.back}>← Orqaga</Text>
      </Pressable>
      <Text style={styles.title}>Qisqa ID kiritish</Text>
      <NumPad value={shortId} onChange={setShortId} onSubmit={lookup} />

      {result && (
        <View style={styles.confirmCard}>
          <Text style={styles.confirmTitle}>Mijozni tasdiqlang</Text>
          <Text style={styles.customerName}>{result.customerFullName}</Text>
          <Text style={styles.meta}>Buyurtma #{result.orderNumber}</Text>
          <Text style={styles.meta}>{result.serviceName}</Text>
          <Text style={styles.meta}>
            Joriy holat: {ORDER_STATUS_LABELS[result.itemStatus] ?? result.itemStatus}
          </Text>
          {result.nextStatus && (
            <Text style={styles.next}>
              Keyingi: {ORDER_STATUS_LABELS[result.nextStatus] ?? result.nextStatus}
            </Text>
          )}

          {user?.role === 'driver' && (
            <Pressable style={styles.photoBtn} onPress={pickEvidence} disabled={uploading}>
              <Text style={styles.photoBtnText}>
                {uploading ? 'Yuklanmoqda...' : 'Dalil rasmi olish'}
              </Text>
            </Pressable>
          )}
          {evidenceUrl && (
            <Image
              source={{ uri: mediaUrl(evidenceUrl) ?? undefined }}
              style={styles.preview}
            />
          )}

          {user?.role === 'packager' && (
            <TextInput
              style={styles.input}
              placeholder="Javon raqami"
              keyboardType="number-pad"
              value={rackNumber}
              onChangeText={setRackNumber}
            />
          )}

          <Pressable
            style={[styles.confirmBtn, !result.nextStatus && styles.disabled]}
            onPress={confirmAndUpdate}
            disabled={!result.nextStatus}
          >
            <Text style={styles.confirmBtnText}>Tasdiqlash va yangilash</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: '#f8fafc', gap: 16 },
  back: { color: '#0d9488', fontWeight: '600', marginTop: 40 },
  title: { fontSize: 22, fontWeight: '700' },
  confirmCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#99f6e4',
    gap: 8,
  },
  confirmTitle: { fontSize: 14, color: '#64748b' },
  customerName: { fontSize: 24, fontWeight: '700', color: '#0f766e' },
  meta: { color: '#475569' },
  next: { color: '#0d9488', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  photoBtn: {
    borderWidth: 1,
    borderColor: '#0d9488',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  photoBtnText: { color: '#0d9488', fontWeight: '600' },
  preview: { width: '100%', height: 160, borderRadius: 12, marginTop: 8 },
  confirmBtn: {
    backgroundColor: '#0d9488',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  disabled: { opacity: 0.5 },
  confirmBtnText: { color: '#fff', fontWeight: '600' },
});
