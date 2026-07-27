-- Click/terminal to'lovlari uchun chek (kvitansiya) rasmi — haydovchi ixtiyoriy
-- yuklaydi, operator/admin kassa topshirig'ida ko'rib tasdiqlaydi.
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS receipt_url text NULL;
