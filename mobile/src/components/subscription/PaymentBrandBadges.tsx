import { Image, View } from "react-native";

/**
 * Rasmiy Click / Payme logolari.
 * Manba: click.uz, cdn.payme.uz (PNG — Metro SVG transformer yo‘q).
 */
export function ClickBrandBadge({ compact }: { compact?: boolean }) {
  if (compact) {
    return (
      <View className="h-5 justify-center">
        <Image
          source={require("../../../assets/payment-brands/click.png")}
          style={{ width: 56, height: 14 }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }
  return (
    <View className="h-8 justify-center">
      <Image
        source={require("../../../assets/payment-brands/click.png")}
        style={{ width: 98, height: 25 }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

export function PaymeBrandBadge() {
  return (
    <View className="h-8 justify-center">
      <Image
        source={require("../../../assets/payment-brands/payme.png")}
        style={{ width: 73, height: 25 }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}
