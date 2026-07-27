-- Development: ish ma'lumotlari va takrorlangan korxonalarni tozalash.
-- Seed (SEED_DATA=true) backend qayta ishga tushganda demo ma'lumotlarni yaratadi.

BEGIN;

TRUNCATE TABLE
  order_activity_logs,
  payments,
  order_items,
  orders
RESTART IDENTITY CASCADE;

TRUNCATE TABLE customers RESTART IDENTITY CASCADE;
DELETE FROM order_sequences;
DELETE FROM services;
DELETE FROM users;
DELETE FROM companies;

COMMIT;
