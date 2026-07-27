-- Mijoz segmenti, manbasi va ixtiyoriy 2-telefon
DO $$ BEGIN
  CREATE TYPE customers_segment_enum AS ENUM ('narx', 'sifat', 'premium', 'blacklist');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE customers_source_enum AS ENUM ('instagram', 'telegram', 'referral', 'manual');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE customers ADD COLUMN IF NOT EXISTS phone_number2 varchar(20) NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS segment customers_segment_enum NOT NULL DEFAULT 'narx';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS source customers_source_enum NOT NULL DEFAULT 'manual';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS source_note varchar(255) NULL;
