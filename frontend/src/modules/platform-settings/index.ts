export { platformSettingsApi } from './api';
export type {
  PlatformAboutView,
  PlatformSettingsView,
  UpdatePlatformSettingsPayload,
} from './api';
export {
  usePlatformAbout,
  usePlatformSettings,
  usePlatformTelegramStatus,
  useUpdatePlatformSettings,
  useSyncTelegramCommands,
  useSyncTelegramWebhook,
  useSendTelegramTest,
  useSendSmsTest,
} from './hooks';
