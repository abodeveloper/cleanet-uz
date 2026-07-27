-- Haydovchi qaytarishda tanlagan taqdir (storage | rewash | reschedule).
-- Qabulda (confirmIntake) oldindan tanlangan bo'ladi; admin o'zgartira oladi.
-- NULL = haydovchi bilmagan, admin hal qiladi.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS intake_disposition varchar(20) NULL;
