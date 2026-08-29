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
  useSendTelegramTest,
} from './hooks';
