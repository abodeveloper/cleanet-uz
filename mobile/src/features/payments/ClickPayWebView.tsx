import { useState } from 'react';
import { ActivityIndicator, Modal, Platform, View } from 'react-native';
import type WebViewType from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/*
 * `react-native-webview` ning web implementatsiyasi yo'q, native moduli esa
 * eski dev-build'da bo'lmasligi mumkin — `LeafletMapView` bilan bir xil yo'l.
 */
function loadWebView(): typeof WebViewType | null {
  if (Platform.OS === 'web') return null;
  try {
    return (require('react-native-webview') as { WebView: typeof WebViewType })
      .WebView;
  } catch {
    return null;
  }
}

const WebView = loadWebView();

export const isClickWebViewAvailable = WebView != null;

/** Backend `return_url` ga shu belgi qo'yadi (`?clickPaid=1`). */
const RETURN_MARK = 'clickPaid=1';

/**
 * Click to'lov sahifasi — ILOVA ICHIDA.
 *
 * Nega `Linking.openURL` emas: `my.click.uz` Click ilovasiga bog'langan
 * (Universal/App Link). Haydovchining telefonida Click bo'lsa havola
 * brauzerda emas, UNING akkauntida ochilar va mijozning kartasini kiritib
 * bo'lmasdi — pul haydovchining kartasidan yechilardi. WebView'da esa
 * Click'ning web sahifasi ochiladi va karta raqami shu yerda kiritiladi.
 *
 * Sahifa ilovaga o'tishga urinsa (`click://`, `intent://`) — to'siladi:
 * `originWhitelist` hammasini o'tkazadi, aks holda WebView ro'yxatdan
 * tashqaridagi sxemani o'zi `Linking.openURL` ga berib yuborardi.
 */
export function ClickPayWebView({
  url,
  visible,
  onClose,
}: {
  url: string;
  visible: boolean;
  /** X, Android Back va Click `return_url` ga qaytarganda — holat yangilansin. */
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);

  if (!WebView) return null;

  const allowRequest = (req: ShouldStartLoadRequest) => {
    if (req.url.includes(RETURN_MARK)) {
      onClose();
      return false;
    }
    return /^https?:\/\//i.test(req.url);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
    >
      <View
        style={{ paddingTop: insets.top, backgroundColor: colors.card }}
        className="flex-1"
      >
        <View className="flex-row items-center gap-2 border-b border-divider px-4 py-2">
          <View className="min-w-0 flex-1">
            <Text variant="heading" numberOfLines={1}>
              {t('mobile.clickPay.title')}
            </Text>
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {t('mobile.clickPay.hint')}
            </Text>
          </View>
          <IconButton
            icon={X}
            onPress={onClose}
            accessibilityLabel={t('common.actions.close')}
          />
        </View>
        <View className="flex-1">
          <WebView
            source={{ uri: url }}
            originWhitelist={['*']}
            onShouldStartLoadWithRequest={allowRequest}
            setSupportMultipleWindows={false}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            style={{ flex: 1 }}
          />
          {loading ? (
            <View className="absolute inset-0 items-center justify-center">
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
