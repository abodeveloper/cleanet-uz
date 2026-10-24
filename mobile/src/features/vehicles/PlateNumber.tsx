import { View } from 'react-native';
import { formatPlate } from '@/modules/driver-tracking';
import { Text } from '~/components/ui';

/**
 * Davlat raqami — O'zbekiston raqam LAVHASIDEK (web `PlateNumber` bilan bir
 * xil): oq fon, qora ramka, chapda viloyat kodi, o'ngda bayroq va «UZ».
 * Har mavzuda OQ — haqiqiy raqam ham shunday. Tanilmagan shakl — oddiy ramkada.
 */
export function PlateNumber({ value }: { value: string | null | undefined }) {
  const plate = formatPlate(value);
  if (!plate) return null;
  const text = { color: '#171717', fontWeight: '700' as const, fontSize: 11, fontFamily: 'Menlo' };
  return (
    <View
      className="h-5 flex-row self-start overflow-hidden rounded-[5px] border"
      style={{ borderColor: '#262626', backgroundColor: '#fff' }}
    >
      {plate.region ? (
        <View className="justify-center border-r px-1" style={{ borderColor: '#262626' }}>
          <Text style={text}>{plate.region}</Text>
        </View>
      ) : null}
      <View className="justify-center px-1.5">
        <Text style={{ ...text, letterSpacing: 0.5 }}>{plate.body}</Text>
      </View>
      {plate.region ? (
        <View className="items-center justify-center border-l px-0.5" style={{ borderColor: '#262626' }}>
          <View className="h-1.5 w-2 overflow-hidden rounded-[1px]">
            <View className="flex-1" style={{ backgroundColor: '#0099b5' }} />
            <View className="flex-1" style={{ backgroundColor: '#fff' }} />
            <View className="flex-1" style={{ backgroundColor: '#1eb53a' }} />
          </View>
          <Text style={{ fontSize: 6, fontWeight: '700', color: '#171717' }}>UZ</Text>
        </View>
      ) : null}
    </View>
  );
}
