// SafeAreaProvider waits for native insets, which never arrive in Jest; use the library's mock.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Reanimated/worklets need native code, and Reanimated's own mock crashes under jest-expo's native
// platform. This covers what the app uses: animations jump straight to their end value.
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) => fn(...args),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const finish = (to: unknown, _config?: unknown, done?: (finished: boolean) => void) => {
    done?.(true);
    return to;
  };
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: <C,>(c: C) => c },
    useSharedValue: <T,>(value: T) => {
      const ref = jest.requireActual<typeof import('react')>('react').useRef({ value });
      const sv = ref.current as { value: T; get?: () => T; set?: (v: T) => void };
      sv.get = () => sv.value;
      sv.set = (v: T) => {
        sv.value = v;
      };
      return sv;
    },
    useAnimatedStyle: (fn: () => object) => fn(),
    useReducedMotion: () => false,
    withTiming: finish,
    withSpring: finish,
    // Gesture handler probes these; its gestures run on the JS thread in tests.
    isSharedValue: () => false,
    useEvent: () => undefined,
    useHandler: () => ({ context: {}, doDependenciesDiffer: false }),
    useComposedEventHandler: () => undefined,
  };
});

// Under defaultPlatform: 'android', Jest resolves NotificationChannelManager.native.js, which loads native modules jest-expo does not mock.
jest.mock('expo-notifications/build/NotificationChannelManager', () => ({
  __esModule: true,
  default: {
    getNotificationChannelAsync: jest.fn(async () => null),
    getNotificationChannelsAsync: jest.fn(async () => []),
    setNotificationChannelAsync: jest.fn(async () => null),
    deleteNotificationChannelAsync: jest.fn(async () => undefined),
  },
}));
jest.mock('expo-notifications/build/NotificationChannelGroupManager', () => ({
  __esModule: true,
  default: {
    getNotificationChannelGroupAsync: jest.fn(async () => null),
    getNotificationChannelGroupsAsync: jest.fn(async () => []),
    setNotificationChannelGroupAsync: jest.fn(async () => null),
    deleteNotificationChannelGroupAsync: jest.fn(async () => undefined),
  },
}));
