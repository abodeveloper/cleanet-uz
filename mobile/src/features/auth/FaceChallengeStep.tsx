import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { ScanFace } from "lucide-react-native";
import { FACE_LOGIN_PATH } from "@/modules/face-auth/face-auth.api";
import {
  FACE_ACTION_KEY,
  faceAttemptsLeft,
  isChallengeUsable,
  type FaceChallenge,
  type LoginTokenResponse,
} from "@/modules/face-auth/face-login";
import { Button, Callout, Text, appToast, getErrorMessage } from "~/components/ui";
import { useTranslation } from "~/i18n";
import { pickSelfie } from "~/lib/pick-image";
import {
  appendLocalImage,
  postMultipart,
  type LocalImageAsset,
} from "~/lib/upload-form-data";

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

  const verify = useMutation({
    mutationFn: (action: LocalImageAsset) => {
      const form = new FormData();
      form.append("challengeId", challenge.id);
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

  return (
    <View className="gap-4">
      <Callout
        icon={ScanFace}
        tone="primary"
        title={
          front
            ? t(
                challenge.action === "turn_left"
                  ? "mobile.faceLogin.step2Left"
                  : "mobile.faceLogin.step2Right",
              )
            : t("mobile.faceLogin.step1")
        }
        description={
          front ? t(FACE_ACTION_KEY[challenge.action]) : t("mobile.faceLogin.noMirror")
        }
      />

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
