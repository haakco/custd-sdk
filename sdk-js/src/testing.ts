// `@haakco/custd-sdk/testing`: an in-memory Custd for app tests, typed against this SDK's DTOs.
export {
  FAKE_CUSTD_API_PATH,
  FAKE_CUSTD_AUTH_PATH,
  FAKE_CUSTD_DEFAULT_AUDIENCE,
  FAKE_CUSTD_DEFAULT_ENVIRONMENT_ID,
  FAKE_CUSTD_ORIGIN,
  FAKE_CUSTD_SITE_KEY,
  FAKE_CUSTD_UNSUPPORTED_ROUTE_CODE,
  type FakeCapturedError,
  FakeCustd,
  type FakeCustdOptions,
  type FakeCustdRecordedRequest,
  type FakeCustdRequest,
  type FakeCustdResponse,
  type FakeIssuedRealtimeGrant,
  type FakePrincipal,
  type FakePublishedRealtimeBatch,
  type FakeRecordedAuditEvent,
  type FakeRecordedUsageFact,
  type FakeSentNotification,
  type FakeStoredFile,
  type FakeTrackedEvent,
  memorySignInStorage,
  signInWithFake,
} from "./testing/fake-custd.js";
export {
  createFakeRealtimeChannel,
  FakeRealtimeChannel,
  type FakeRealtimeChannelOptions,
  FakeWebSocket,
} from "./testing/fake-realtime.js";
export { FakeCustdProblem } from "./testing/fake-results.js";
