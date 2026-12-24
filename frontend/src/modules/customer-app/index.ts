export { customerAppApi } from './api/customer-app.api';

/**
 * «Yaqinlarni kuzatish» yashirilgan (egasi 2026-12-02). Server ham o'chiq
 * (`FAMILY_SWITCH`) — bu faqat ko'rinish: qaytarishda ikkalasi `true`.
 */
export const CUSTOMER_FAMILY_ENABLED = false;
export { loadTelegramWebApp, type TelegramWebApp } from './telegram-webapp';
export { createBrowserWebApp, browserBackStore } from './browser-webapp';
export {
  readWebToken,
  saveWebToken,
  clearWebToken,
  readWebLocale,
  saveWebLocale,
} from './web-session-store';
export type {
  CustomerAppActiveOrder,
  CustomerAppProgress,
  CustomerAppCatalog,
  CustomerAppCatalogService,
  CustomerAppWork,
  CustomerAppAnnouncement,
  CustomerAppArticle,
  CustomerAppArticleCard,
  CustomerAppPayResult,
  CustomerAppRequestInput,
  CustomerAppRequestWhen,
  CustomerAppLocale,
  CustomerAppOrderDetail,
  CustomerAppOrderSummary,
  CustomerAppOverview,
  CustomerAppSession,
  CustomerAppWebBoot,
  CustomerAppCodeSent,
  CustomerAppCourier,
  CustomerAppBrand,
  CustomerAppAddress,
  CustomerAppPayment,
  CustomerAppMessage,
  CustomerAppMessages,
  CustomerAppGeoHit,
  CustomerAppSavedAddress,
  CustomerAppSavedAddressInput,
  CustomerAppRatingReason,
  CustomerAppFamilyCard,
  CustomerAppViewer,
  CustomerAppPrivacyState,
  CustomerAppPrivacyPolicy,
  CustomerAppPromo,
  CustomerAppPromoOffers,
  CustomerAppPromoCheck,
  CustomerAppPromoRejection,
  CustomerAppReferral,
  CustomerAppBonus,
  CustomerAppGift,
  CustomerPayMethod,
  CustomerAppAiAction,
  CustomerAppAiChat,
  CustomerAppAiEstimate,
  CustomerAppAiMessage,
  CustomerAppAiOrderDraft,
  CustomerAppAiTurn,
} from './types';
export { CUSTOMER_APP_RATING_REASONS, CUSTOMER_APP_CANCEL_REASONS, type CustomerAppCancelReason } from './types';
export { DEFAULT_BRAND, brandTones, logoKindFromSize, type BrandTones } from './brand-color';
export { readBrandColor, saveBrandColor } from './brand-cache';
export { announcementDiscount } from './announcement-discount';
