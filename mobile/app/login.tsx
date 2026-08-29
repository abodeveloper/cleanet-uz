import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { authApi } from "@/modules/auth/api/auth.api";
import { AuthScreen } from "~/components/app/AuthScreen";
import {
  Button,
  PasswordField,
  PhoneField,
  Text,
  appToast,
  getErrorMessage,
} from "~/components/ui";
import { useTranslation } from "~/i18n";
import { useAuthStore } from "~/stores/auth-store";

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const params = useLocalSearchParams<{ phone?: string }>();

  const [phone, setPhone] = useState(
    typeof params.phone === "string" && params.phone.startsWith("+998")
      ? params.phone
      : "",
  );
  const [password, setPassword] = useState("");

  const login = useMutation({
    mutationFn: () => authApi.login({ phone, password }),
    onSuccess: async (data) => {
      await setAuth(data.accessToken, data.user);
      router.replace("/");
    },
    onError: (error) => {
      appToast.error(getErrorMessage(error) ?? t("mobile.login.failed"));
    },
  });

  const canSubmit = phone.length === 13 && password.length >= 6;

  return (
    <AuthScreen
      title={t("login.form.title")}
      description={t("login.form.description")}
    >
      <View className="gap-4">
        <PhoneField
          label={t("login.form.phoneLabel")}
          value={phone}
          onChangeValue={setPhone}
          autoFocus={!phone}
          required
        />

        <PasswordField
          label={t("login.form.passwordLabel")}
          value={password}
          onChangeText={setPassword}
          placeholder="••••••"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => {
            if (canSubmit) login.mutate();
          }}
          required
        />

        <View className="flex-row items-center justify-end">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("login.form.forgotPassword")}
            hitSlop={8}
            onPress={() =>
              router.push({
                pathname: "/password-reset",
                params: phone.length === 13 ? { phone } : undefined,
              })
            }
            className="py-1"
          >
            <Text variant="body" tone="primary" className="font-semibold">
              {t("login.form.forgotPassword")}
            </Text>
          </Pressable>
        </View>

        <Button
          label={t("login.form.submit")}
          size="lg"
          fullWidth
          haptic="medium"
          loading={login.isPending}
          disabled={!canSubmit}
          onPress={() => login.mutate()}
        />
      </View>
    </AuthScreen>
  );
}
