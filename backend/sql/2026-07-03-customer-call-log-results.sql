-- Qo'ng'iroq natijasi turlari
ALTER TYPE customer_call_log_type ADD VALUE IF NOT EXISTS 'follow_up_no_order';
ALTER TYPE customer_call_log_type ADD VALUE IF NOT EXISTS 'follow_up_declined_after_call';
ALTER TYPE customer_call_log_type ADD VALUE IF NOT EXISTS 'follow_up_unreachable';
