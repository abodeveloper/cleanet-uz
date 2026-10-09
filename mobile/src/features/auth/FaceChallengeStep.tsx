import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ScanFace,
} from "lucide-react-native";
import { FACE_LOGIN_PATH } from "@/modules/face-auth/face-auth.api";
import { clientDevice } from "~/lib/client-device";
import {
  FACE_ACTION_KEY,
  FACE_CHALLENGE_MAX_ATTEMPTS,
  faceAttemptsLeft,
  isChallengeUsable,
  type FaceChallenge,
  type LoginTokenResponse,
} from "@/modules/face-auth/face-login";
import { Button, Text, appToast, getErrorMessage } from "~/components/ui";
import { useTranslation } from "~/i18n";
import { cn } from "~/lib/utils";
import { pickSelfie } from "~/lib/pick-image";
import {
  appendLocalImage,
  postMultipart,
  type LocalImageAsset,
} from "~/lib/upload-form-data";
import { useThemeColors } from "~/theme/ThemeProvider";

/**
 * Kirishning 2-qadami (mobil): ikki surat — to'g'ri qaragan va buyruq
 * bo'yicha burilgan. Jonli kamera oynasi yo'q (qo'shimcha native modul
 * kerak bo'lardi), shuning uchun tizim kamerasi ikki marta ochiladi.
 * Hukm serverda; surat ko'zgulanmagan bo'lishi shart (`face-rules.ts`).
 */
export function FaceChallengeStep({
  challenge,
  onSuccess,
  onBack,
}: {
  challenge: FaceChallenge;
  onSuccess: (data: LoginTokenResponse) => void;
  /** Parol qadamiga qaytish (muddat yoki urinishlar tugadi). */
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [front, setFront] = useState<LocalImageAsset | null>(null);
  const [failed, setFailed] = useState(0);
  const colors = useThemeColors();
  const Icon = !front
    ? ScanFace
    : challenge.action === "turn_left"
      ? ArrowLeft
      : ArrowRight;

  const verify = useMutation({
    mutationFn: (action: LocalImageAsset) => {
      const form = new FormData();
      form.append("challengeId", challenge.id);
      const device = clientDevice();
      if (device.clientPlatform) form.append("clientPlatform", device.clientPlatform);
      if (device.deviceName) form.append("deviceName", device.deviceName);
      appendLocalImage(form, "front", front as LocalImageAsset, "front");
      appendLocalImage(form, "action", action, "action");
      return postMultipart<LoginTokenResponse>(FACE_LOGIN_PATH, form);
    },
    onSuccess,
    onError: (error) => {
      const next = failed + 1;
      setFailed(next);
      setFront(null);
      const message = getErrorMessage(error) ?? t("faceLogin.challenge.failed");
      if (!isChallengeUsable(challenge, next)) {
        appToast.error(message);
        onBack();
        return;
      }
      appToast.error(
        `${message} ${t("faceLogin.challenge.attemptsLeft", {
          count: faceAttemptsLeft(next),
        })}`,
      );
    },
  });

  const take = async () => {
    if (!isChallengeUsable(challenge, failed)) {
      appToast.error(t("faceLogin.challenge.expired"));
      onBack();
      return;
    }
    try {
      const shot = await pickSelfie();
      if (!shot) {
        appToast.error(t("mobile.faceLogin.cancelled"));
        return;
      }
      if (!front) setFront(shot);
      else verify.mutate(shot);
    } catch (error) {
      appToast.error(getErrorMessage(error) ?? t("faceLogin.camera.denied"));
    }
  };

  const turnKey = FACE_ACTION_KEY[challenge.action];
  const steps = [t("faceLogin.challenge.step1"), t(turnKey)];
  const current = front ? 1 : 0;

  return (
    <View className="gap-5">
      <View className="flex-row gap-2">
        {steps.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <View
              key={label}
              className={cn(
                "flex-1 flex-row items-center gap-2 rounded-xl border px-3 py-2.5",
                active
                  ? "border-primary/40 bg-primary/5"
                  : done
                    ? "border-success/30 bg-success/5"
                    : "border-border",
              )}
            >
              <View
                className={cn(
                  "size-5 items-center justify-center rounded-full",
                  done ? "bg-success" : active ? "bg-primary" : "bg-muted",
                )}
              >
                {done ? (
                  <Check size={12} color="#fff" />
                ) : (
                  <Text
                    variant="caption"
                    className={cn(
                      "font-semibold",
                      active ? "text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    {i + 1}
                  </Text>
                )}
              </View>
              <Text
                variant="caption"
                numberOfLines={1}
                className={cn("flex-1 font-medium", !active && !done && "text-muted-foreground")}
              >
                {label}
              </Text>
            </View>
          );
        })}
      </View>

      <View className="items-center gap-3 py-2">
        <View className="size-24 items-center justify-center rounded-full border-2 border-primary/30 bg-primary/5">
          <Icon size={44} color={colors.primary} />
        </View>
        <View className="items-center gap-1">
          <Text variant="caption" tone="muted">
            {t("mobile.faceLogin.stepOf", { step: current + 1 })}
          </Text>
          <Text variant="title" className="text-center">
            {steps[current]}
          </Text>
          <Text variant="body" tone="muted" className="text-center">
            {front
              ? t("faceLogin.challenge.turnHint")
              : t("mobile.faceLogin.noMirror")}
          </Text>
        </View>
        {failed > 0 && (
          <View className="flex-row items-center gap-2">
            <Text variant="caption" tone="muted">
              {t("faceLogin.challenge.attemptsLeft", {
                count: faceAttemptsLeft(failed),
              })}
            </Text>
            <View className="flex-row gap-1">
              {Array.from({ length: FACE_CHALLENGE_MAX_ATTEMPTS }, (_, i) => (
                <View
                  key={i}
                  className={cn(
                    "size-1.5 rounded-full",
                    i < faceAttemptsLeft(failed) ? "bg-primary" : "bg-border",
                  )}
                />
              ))}
            </View>
          </View>
        )}
      </View>

      <Button
        label={t(front ? "mobile.faceLogin.takeSecond" : "mobile.faceLogin.takeFirst")}
        size="lg"
        fullWidth
        haptic="medium"
        loading={verify.isPending}
        onPress={() => void take()}
      />

      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        disabled={verify.isPending}
        onPress={onBack}
        className="items-center py-1"
      >
        <Text variant="body" tone="muted" className="font-semibold">
          {t("faceLogin.challenge.back")}
        </Text>
      </Pressable>
    </View>
  );
}
