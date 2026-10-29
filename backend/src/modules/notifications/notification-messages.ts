/**
 * Ilova ichidagi bildirishnoma matnining KALITLARI.
 *
 * Backend `data.msg` da shu kalitni yuboradi, frontend esa uni foydalanuvchi
 * tilida chizadi (`notif.<kalit>.title` / `.body`). Kalit ro'yxati shu yerda
 * yagona manba:
 *
 *  • router faqat shu turdagi kalitni yubora oladi (TypeScript tekshiradi);
 *  • `notification-messages-coverage.spec.ts` har bir kalit TO'RTALA tilda
 *    tarjima qilinganini tekshiradi.
 *
 * Yangi bildirishnoma qo'shsangiz: kalitni shu ro'yxatga qo'shing va
 * `frontend/src/i18n/locales/*` dagi `notif` blokiga to'rtala tilda yozing.
 */
export const NOTIFICATION_MESSAGE_KEYS = [
  'item_not_arrived',
  'item_not_arrived_watch',
  'item_extra_arrived',
  'item_extra_arrived_watch',
  'item_lost',
  'item_found',
  'item_cancelled',
  // Yangi buyurtma
  'new_order_open',
  'new_order_open_express',
  'new_order_open_urgent',
  'onsite_order_open',
  // Tayinlash
  'pickup_assigned',
  'pickup_assigned_express',
  'pickup_assigned_urgent',
  'onsite_assigned',
  // Vazifa boshqa xodimga o'tdi — avvalgisiga xabar
  'pickup_unassigned',
  'onsite_unassigned',
  'delivery_unassigned',
  // Xodim o'zi voz kechdi — operator/rahbarga
  'pickup_released',
  'delivery_released',
  'onsite_released',
  // Taqsimlash: navbat, qaytarish so'rovi, haydovchidan haydovchiga berish
  'delivery_pool_open',
  'driver_return_request',
  'driver_return_rejected',
  'order_transfer_request',
  'order_transfer_rejected',
  'order_transfer_expired',
  // Joyida qayta yuvish
  'onsite_rewash_requested',
  'onsite_rewash_requested_pending',
  // Buyurtmani olish
  'order_claimed',
  'onsite_order_claimed',
  // Sex navbati
  'pickup_items_recorded',
  'order_items_added',
  'item_washed',
  // Quritish muddati sozlangan korxonada
  'item_drying',
  'item_dry_ready',
  'item_rewash',
  'item_rewash_mine',
  'item_rewash_driver',
  'item_rewash_driver_mine',
  'item_rewash_packager',
  'item_rewash_packager_mine',
  'item_rewash_packaged_mine',
  'item_rewash_driver_packaged_mine',
  'item_rewash_packager_packaged_mine',
  'order_packaged',
  // Yetkazish
  'delivery_assigned',
  'delivery_assigned_express',
  'delivery_assigned_urgent',
  'delivery_rescheduled',
  'delivery_completed',
  'onsite_completed',
  'returned_from_delivery',
  // Sexga qabul
  'intake_pending_pickup',
  'intake_pending_rework',
  'intake_pending_not_accepted',
  'customer_dropoff_waiting',
  'customer_dropoff_waiting_express',
  'customer_dropoff_waiting_urgent',
  'returned_for_rewash',
  // Sexdan berish (dual)
  'dispatch_staff_handed',
  'dispatch_staff_handed_watch',
  'dispatch_driver_received',
  'dispatch_driver_received_watch',
  'dispatch_confirmed',
  'dispatch_confirmed_driver',
  'dispatch_undone_staff',
  'dispatch_undone_driver',
  'dispatch_undone_rejected',
  // To'lov
  'payment_received',
  'payment_received_advance',
  'payment_received_click',
  'payment_received_click_advance',
  'order_closed',
  'order_closed_debt',
  'payment_collected_cash',
  'payment_collected_cash_advance',
  'payment_collected_digital',
  'payment_collected_digital_advance',
  'payment_collected_digital_noreceipt',
  'payment_collected_digital_noreceipt_advance',
  'payment_collected_mixed',
  'payment_collected_mixed_cash',
  'payment_advance_cancelled',
  'payment_advance_edited',
  'payment_advance_link_created',
  'payment_advance_link_edited',
  'payment_advance_link_cancelled',
  'payment_advance_link_expired',
  'payment_link_cancelled',
  'payment_link_expired',
  'payment_cancelled',
  'payment_edited',
  'payment_handover_confirmed_cash',
  'payment_handover_confirmed_digital',
  'payment_handover_rejected_penalty',
  'payment_handover_rejected_debt',
  'debt_repaid',
  'amount_waived',
  'waiver_requested',
  'waiver_approved',
  'waiver_rejected',
  // Qo'lda mukofot / jarima (xodim hisobi)
  'payroll_penalty_recorded',
  'payroll_bonus_recorded',
  'payroll_penalty_deleted',
  'payroll_bonus_deleted',
  // Sexga qo'shilish
  'washer_join_requested',
  'packager_join_requested',
  'washer_joined_lead',
  'washer_joined_approved',
  'packager_joined_lead',
  'packager_joined_approved',
  // Ombor
  'storage_requested',
  'storage_confirmed',
  // Eslatmalar (scheduler)
  'pickup_reminder',
  'pickup_reminder_open',
  'onsite_reminder',
  'onsite_reminder_open',
  'delivery_reminder',
  'delivery_reminder_open',
  'storage_prior',
  'storage_today',
  'promise_prior',
  'promise_today',
  'promise_overdue',
  'followup_reminder',
  'quality_call_reminder',
  'quality_complaint',
  'customer_rating_low',
  'bot_order_request',
  'bot_order_request_new',
  'order_request_callback',
  'express_waiting',
  // Nazorat varianti: operator/rahbar ishni O'ZI bajarmaydi — unga boshqa matn
  'express_waiting_watch',
  'urgent_waiting',
  'urgent_waiting_watch',
  'order_marked_urgent',
  'order_marked_urgent_watch',
  'order_urgent_cleared',
  'order_type_changed_express',
  'order_type_changed_express_watch',
  'order_type_changed_standard',
  'promise_recalculated',
  'express_stuck_wash',
  'express_stuck_pack',
  'express_stuck_ready',
  'express_stuck_wash_watch',
  'express_stuck_pack_watch',
  'urgent_stuck_wash',
  'urgent_stuck_pack',
  'urgent_stuck_ready',
  'urgent_stuck_wash_watch',
  'urgent_stuck_pack_watch',
  // Logistika taxtasi «Diqqat» + tashrif nomuvofiqligi
  'logistics_unassigned_overdue',
  'logistics_absent_holds',
  'logistics_driver_overdue',
  'logistics_stuck_en_route',
  'logistics_stuck_in_van',
  'logistics_stuck_handover',
  'logistics_signal_lost',
  'logistics_missing_coords',
  'logistics_pause_overrun',
  'logistics_visit_mismatch',
  'debt_prior',
  'debt_today',
  // Chiqim: tasdiq kutmoqda / tasdiqlandi / rad etildi
  'expense_pending',
  'expense_cash_ack',
  'expense_pending_employee',
  'expense_approved',
  'expense_rejected',
  // Kassalar: pul topshirildi (qabul qiling) / qabul qilindi / rad etildi
  'money_transfer_pending',
  'money_transfer_confirmed',
  'money_transfer_rejected',
  'money_transfer_cancelled',
  // Kun kamomad / ortiqcha bilan yopildi — rahbarga
  'cash_close_shortage',
  'cash_close_surplus',
  // Smena FARQ bilan topshirildi — rahbarga (kassa-model.md, 6-qoida)
  'cash_shift_shortage',
  'cash_shift_surplus',
  // Davomat: kuzatuvchiga (kechikdi / erta ketdi / kelmadi), qaror kerak
  // (joy shubhali / yuz mos kelmadi) va xodimning o'ziga (eslatma / o'zgartirildi)
  'attendance_late',
  'attendance_early_leave',
  'attendance_absent',
  'attendance_review_pending',
  'attendance_face_rejected',
  'attendance_reminder',
  'attendance_checkout_reminder',
  'attendance_changed',
  // Mashinalar: tracker signallari (boshqarish huquqi borlarga) va
  // haydovchi almashinuvi (ajratilgan haydovchiga / yo'lda qolgan bo'lsa)
  'vehicle_power_cut',
  'vehicle_offline',
  'vehicle_overspeed',
  'vehicle_after_hours',
  'vehicle_after_hours_nodriver',
  'vehicle_not_returned',
  'vehicle_handover_request',
  'vehicle_handover_request_far',
  'vehicle_handover_request_noloc',
  'vehicle_handover_request_stale',
  'vehicle_handover_approved',
  'vehicle_handover_rejected',
  'vehicle_handover_expired',
  'vehicle_assigned',
  'vehicle_taken',
  'vehicle_taken_released',
  'vehicle_driver_conflict',
  'vehicle_released_away',
  // Dvigatelni masofadan bloklash / yoqish (huquq egalari + haydovchiga)
  'vehicle_engine_stopped',
  'vehicle_engine_stopped_sms',
  'vehicle_engine_resumed',
  'vehicle_engine_resumed_sms',
  // Ertalabki biznes tahlili — rahbar va menejerga (AI yordamchi tekshiruvlari)
  'business_health_daily',
  // Haftalik biznes xulosasi — rahbar va menejerga
  'business_health_weekly',
  // Xodim AI yordamchidan so'ragan buyurtma kuzatuvi
  'assistant_watch_stays',
  'assistant_watch_changed',
  // Ichki tartib-qoidalar yangilandi (izohli va izohsiz variant)
  'rules_updated',
  'rules_updated_note',
  // Yo'qotish ishi: muddati o'tdi / yopildi.
  //
  // Nazorat varianti (`_watch`) bu yerda YO'Q va bu ataylab: ish
  // biriktirilmaydi, ya'ni «kimni kutamiz?» degan savol tug'ilmaydi —
  // qaror `LOSS_RESOLVE` huquqidagi HAR KIMDA, shuning uchun hammaga
  // bajaruvchi varianti ketadi.
  'loss_case_overdue',
  'payroll_closed_auto',
  // Ish tarifi / asosiy maosh o'zgardi — tarifi o'zgargan xodimning O'ZIGA.
  'pay_rate_changed',
  'rewash_charged',
  'rewash_charged_free',
  'rewash_charged_pay_only',
  'rewash_rule_changed',
  'rewash_rule_cancelled',
  'pay_rate_cancelled',
  'pay_base_changed',
  // Rag'bat qoidalari — qoida o'zgarishi, jamoa pog'onaga yetdi, kun natijasi.
  'incentive_rule_created',
  'incentive_rule_changed',
  'incentive_rule_paused',
  'incentive_rule_resumed',
  'incentive_rule_cancelled',
  'incentive_team_reached',
  'incentive_goal_reached',
  'incentive_awarded',
  'incentive_missed',
  'incentive_cancelled',
  'loss_case_resolved',
  'loss_case_reopened',
] as const;

export type NotificationMessageKey = (typeof NOTIFICATION_MESSAGE_KEYS)[number];
