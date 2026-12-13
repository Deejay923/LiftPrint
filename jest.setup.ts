// SafeAreaProvider waits for native insets, which never arrive in Jest; use the library's mock.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
