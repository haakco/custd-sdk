// React Native and Expo entry (`@haakco/custd-sdk/react-native`). It needs no Node module and no
// browser page: storage, randomness and the sign-in browser come from the app.

export type * from "./app-items.js";
export { APP_ITEM_ERROR_CODES, AppItemError, appItemOwnerUrl, appItemShareUrl, parseAppItemLink } from "./app-items.js";
export { type AppChannelWatchHandle, type WatchChannelOptions, watchChannel } from "./app-live.js";
export { AppPushChannel, appRealtimeUrl, globalWebSocketFactory } from "./app-push.js";
export {
  fetchHostedAppDiscovery,
  HOSTED_APP_DISCOVERY_PATH,
  type HostedAppDiscovery,
  HostedAppError,
} from "./hosted-app.js";
export {
  createMobileAsyncQueueStorage,
  createMobileFlushTriggers,
  type MobileAppState,
  type MobileFlushTriggerOptions,
  type MobileKeyValueStorage,
  type MobileNetwork,
} from "./mobile-adapter.js";
export * from "./mobile-error-capture.js";
export { AppEventTracker, type AppEventTrackerConfig } from "./mobile-events.js";
export {
  AppSignIn,
  type AppSignInConfig,
  type AuthBrowser,
  type MobileCrypto,
  type SecureItems,
  SignInCancelledError,
  secureTokenStore,
} from "./mobile-sign-in.js";
export {
  type CustdDiscoveryNativeSignIn,
  MemoryNativeTokenStore,
  type NativeStoredTokens,
  type NativeTokenStore,
} from "./native-session.js";
