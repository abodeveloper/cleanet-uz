-- Korxona bildirishnoma sozlamalari (har korxonaga bitta qator).
-- preferences: { "<topicKey>": { "in_app": bool, "sms": bool, "telegram": bool } }.
-- Yozilmagan qiymat = standart (yoniq).

CREATE TABLE IF NOT EXISTS company_notification_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_company_notification_settings_company
  ON company_notification_settings (company_id);
