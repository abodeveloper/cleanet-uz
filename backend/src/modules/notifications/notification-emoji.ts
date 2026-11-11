/**
 * In-app Lucide ikonkalariga mos Telegram emoji.
 * Frontend: NotificationBell TYPE_ICON bilan sinxron tuting.
 */
const TYPE_EMOJI: Record<string, string> = {
  // Yangi buyurtma
  order_created: '📋',
  order_claimed: '✅',
  delivery_pool_open: '📦',
  driver_return_request: '↩️',
  order_transfer_request: '🔁',
  order_transfer_answered: '🔁',
  express_waiting: '⚡',
  urgent_waiting: '⚠️',
  order_marked_urgent: '⚠️',
  order_urgent_cleared: '✅',
  order_type_changed: '⚡',
  promise_recalculated: '📅',
  express_stuck_wash: '⚡',
  express_stuck_pack: '⚡',
  express_stuck_ready: '⚡',
  logistics_unassigned_overdue: '⚠️',
  logistics_absent_holds: '⚠️',
  logistics_driver_overdue: '⚠️',
  logistics_stuck_en_route: '🧭',
  logistics_stuck_in_van: '🚚',
  logistics_stuck_handover: '⏳',
  logistics_signal_lost: '📡',
  logistics_missing_coords: '📍',
  logistics_pause_overrun: '⏸️',
  logistics_visit_mismatch: '📍',
  logistics_driver_shortage: '🚐',
  logistics_drivers_called: '📣',
  off_hours_order_open: '🌙',
  off_hours_order_unclaimed: '🌙',
  urgent_stuck_wash: '⚠️',
  urgent_stuck_pack: '⚠️',
  urgent_stuck_ready: '⚠️',
  // Olib kelish
  pickup_driver_assigned: '🚚',
  pickup_reminder: '⏰',
  // Joyida yuvish
  on_site_washer_assigned: '🧽',
  on_site_reminder: '⏰',
  on_site_rewash_requested: '🔄',
  on_site_completed: '✅',
  // Sexga qabul
  intake_pending: '📥',
  customer_dropoff_waiting: '🚶',
  // Yuvish
  pickup_items_recorded: '💧',
  order_items_added: '📦',
  item_rewash: '🔄',
  washer_join_requested: '👤',
  washer_joined: '👥',
  // Qadoqlash
  item_washed: '📦',
  packager_join_requested: '👤',
  packager_joined: '👥',
  order_packaged: '✅',
  // Yetkazish
  delivery_driver_assigned: '🚚',
  delivery_rescheduled: '📅',
  delivery_reminder: '⏰',
  delivery_completed: '✅',
  returned_from_delivery: '↩️',
  dispatch_staff_handed: '📦',
  dispatch_driver_received: '🖐️',
  dispatch_confirmed: '✅',
  dispatch_undone: '↩️',
  // To'lovlar
  payment_received: '💰',
  payment_collected_by_driver: '🤝',
  payment_collected_by_on_site_washer: '🤝',
  payment_handover_confirmed: '✔️',
  payment_handover_rejected: '⚠️',
  debt_repaid: '🪙',
  amount_waived: '٪',
  waiver_requested: '✋',
  waiver_approved: '✅',
  waiver_rejected: '⚖️',
  order_closed: '✅',
  // Ombor
  storage_requested: '📭',
  storage_confirmed: '🏭',
  storage_retrieval_prior: '📅',
  storage_retrieval_today: '📅',
  promise_deadline_prior: '📅',
  promise_deadline_today: '📅',
  promise_deadline_overdue: '⚠️',
  // Qayta qo'ng'iroq / sifat
  followup_reminder: '📞',
  quality_call_reminder: '✨',
  quality_complaint: '⚠️',
  customer_rating_low: '⭐',
  bot_order_request: '🧺',
  order_request_callback: '📞',
  expense_pending: '🧾',
  expense_cash_ack: '🧾',
  money_transfer_pending: '💵',
  money_transfer_confirmed: '✅',
  money_transfer_rejected: '↩️',
  money_transfer_cancelled: '🚫',
  cash_close_shortage: '⚠️',
  attendance_late: '⏰',
  attendance_early_leave: '🚪',
  attendance_absent: '❌',
  business_health_daily: '📊',
  business_health_weekly: '🗓️',
  assistant_watch: '👀',
  attendance_review_pending: '📍',
  attendance_face_rejected: '🚨',
  attendance_reminder: '⏰',
  attendance_checkout_reminder: '🚪',
  attendance_changed: '✏️',
  vehicle_power_cut: '🔌',
  vehicle_offline: '📡',
  vehicle_overspeed: '🚨',
  vehicle_after_hours: '🌙',
  vehicle_not_returned: '🏁',
  vehicle_handover_request: '🔑',
  vehicle_handover_decided: '🔑',
  vehicle_assigned: '🚐',
  vehicle_taken: '🚐',
  vehicle_driver_conflict: '⚠️',
  vehicle_released_away: '🅿️',
  vehicle_engine_stopped: '⛔',
  vehicle_engine_resumed: '🔑',
  cash_close_surplus: '➕',
  expense_approved: '✅',
  expense_rejected: '🚫',
  loss_case_resolved: '⚖️',
  loss_case_reopened: '🔓',
  // Oylikni yopish — kalendar amali, jarima/mukofot bilan chalkashmasin.
  payroll_closed_auto: '🔒',
  pay_rate_changed: '💱',
  rewash_charged: '🔁',
  rewash_rule_changed: '📋',
  rewash_rule_cancelled: '↩️',
  pay_rate_cancelled: '↩️',
  pay_base_changed: '💱',
  incentive_rule_created: '🏆',
  incentive_rule_changed: '🏆',
  incentive_rule_paused: '⏸️',
  incentive_rule_resumed: '▶️',
  incentive_rule_cancelled: '↩️',
  incentive_team_reached: '🎯',
  incentive_goal_reached: '🏁',
  incentive_awarded: '🏆',
  incentive_missed: '📉',
  incentive_cancelled: '↩️',
  payroll_penalty_recorded: '⚠️',
  payroll_bonus_recorded: '🎁',
  payroll_penalty_deleted: '✅',
  payroll_bonus_deleted: '↩️',
  // Qarz
  debt_reminder: '📅',
  // Xavfsizlik
  security_first_login: '👋',
  security_new_device: '🔐',
  security_login_bruteforce: '🚨',
  security_face_rejected: '🛑',
  // Obuna
  subscription_expiring: '⏳',
  subscription_expired: '⛔',
  rules_updated: '📋',
  subscription_renewed: '♻️',
  subscription_suspended: '⏸️',
  subscription_resumed: '▶️',
  subscription_cancelled: '🚫',
  subscription_payment_cancelled: '↩️',
};

const TOPIC_EMOJI: Record<string, string> = {
  customer_debt: '💳',
  // Brend sarlavhasi allaqachon 🧺 — bir xabarda ikki marta turmasin.
  customer_ready: '✅',
  customer_pickup: '🚚',
  customer_onsite_visit: '🧽',
  customer_delivery: '🚚',
  customer_status: '📦',
};

const CATEGORY_EMOJI: Record<string, string> = {
  order: '📦',
  task: '🚚',
  payment: '💰',
  warehouse: '🏭',
  system: '🔔',
};

/** Bildirishnoma turi / mavzu / kategoriya bo‘yicha emoji. */
export function notificationEmoji(params: {
  type?: string | null;
  topic?: string | null;
  category?: string | null;
}): string {
  const { type, topic, category } = params;
  if (type && TYPE_EMOJI[type]) return TYPE_EMOJI[type];
  if (topic && TOPIC_EMOJI[topic]) return TOPIC_EMOJI[topic];
  if (category && CATEGORY_EMOJI[category]) return CATEGORY_EMOJI[category];
  return '🔔';
}
