-- Vaqtli eslatmalar (scheduler) uchun takrorlanmaslik belgisi.
-- Har bir eslatma bir marta yuboriladi; reminder_key unikal.

CREATE TABLE IF NOT EXISTS notification_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  reminder_key varchar(120) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_reminders_key
  ON notification_reminders (reminder_key);
