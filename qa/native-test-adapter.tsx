// Test-only DOM adapter. Native rendering, SecureStore, and gestures are covered by Maestro on a device.
import React, { type ReactNode } from 'react';

type Props = Record<string, unknown> & {
  children?: ReactNode;
  testID?: string;
  value?: string;
  onChangeText?: (s: string) => void;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: string;
  secureTextEntry?: boolean;
  visible?: boolean;
  source?: { uri?: string } | number;
  onError?: () => void;
  placeholder?: string;
};

const view =
  (tag: 'div' | 'span') =>
  ({ children, testID, accessibilityLabel }: Props) =>
    React.createElement(
      tag,
      { 'data-testid': testID, 'aria-label': accessibilityLabel },
      children,
    );

export const View = view('div');
export const Text = view('span');
export const SafeAreaView = View;
export const SafeAreaProvider = View;
export const ScrollView = View;

export const ActivityIndicator = () => <span role="status" aria-label="Loading" />;
export const RefreshControl = () => null;

export const Image = ({ source, accessibilityLabel }: Props) => {
  const uri =
    source && typeof source === 'object' && 'uri' in source ? source.uri : undefined;
  return uri ? <img src={uri} alt={accessibilityLabel ?? ''} /> : null;
};

export const Modal = ({ visible, children }: Props) =>
  visible ? <div role="dialog">{children}</div> : null;

export const Pressable = ({
  children,
  onPress,
  disabled,
  testID,
  accessibilityLabel,
}: Props) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onPress}
    data-testid={testID}
    aria-label={accessibilityLabel}
  >
    {children}
  </button>
);

export const TextInput = ({
  value,
  onChangeText,
  testID,
  accessibilityLabel,
  secureTextEntry,
  placeholder,
}: Props) => (
  <input
    aria-label={accessibilityLabel}
    data-testid={testID}
    placeholder={placeholder}
    type={secureTextEntry ? 'password' : 'text'}
    value={value ?? ''}
    onChange={(event) => onChangeText?.(event.target.value)}
  />
);

export const StyleSheet = {
  create: <T,>(value: T): T => value,
  flatten: (value: unknown) => value,
};

export const Platform = { OS: 'web' };
export const Alert = { alert: () => {} };

const subscription = { remove() {} };
export const AppState = { addEventListener: () => subscription };
export const Linking = {
  getInitialURL: async () => null as string | null,
  addEventListener: () => subscription,
};

export const setItemAsync = async () => {};
export const deleteItemAsync = async () => {};
export const getItemAsync = async () => null as string | null;

// react-native-svg DOM mocks
type SvgProps = Record<string, unknown> & { children?: ReactNode };
function svgElement(tag: string) {
  return ({ children, ...rest }: SvgProps) => {
    const domProps: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(rest)) {
      if (key !== 'style' && val !== undefined) domProps[key] = val;
    }
    return React.createElement(tag, domProps, children);
  };
}

export const Svg = svgElement('svg');
export const Circle = svgElement('circle');
export const Path = svgElement('path');
export const Rect = svgElement('rect');
export const Line = svgElement('line');
export const G = svgElement('g');
export const Polygon = svgElement('polygon');
export const Polyline = svgElement('polyline');
export const Ellipse = svgElement('ellipse');
export const Defs = svgElement('defs');
export const LinearGradient = svgElement('linearGradient');
export const Stop = svgElement('stop');
export default Svg;

// expo-notifications DOM mocks
export const AndroidImportance = {
  UNKNOWN: 0,
  UNSPECIFIED: 1,
  NONE: 2,
  MIN: 3,
  LOW: 4,
  DEFAULT: 5,
  HIGH: 6,
  MAX: 7,
};

export const SchedulableTriggerInputTypes = {
  CALENDAR: 'calendar',
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
  DATE: 'date',
  TIME_INTERVAL: 'timeInterval',
} as const;

export const setNotificationHandler = () => {};
export const getPermissionsAsync = async () => ({ status: 'granted', granted: true });
export const requestPermissionsAsync = async () => ({ status: 'granted', granted: true });
export const setNotificationChannelAsync = async () => null;
export const scheduleNotificationAsync = async () => 'test-notification-id';
export const cancelAllScheduledNotificationsAsync = async () => {};
export const cancelScheduledNotificationAsync = async () => {};
export const getAllScheduledNotificationsAsync = async () => [];

// expo-constants DOM mocks
export const expoConfig = {
  name: 'Shiftline',
  slug: 'shiftline',
  scheme: 'shiftline',
};
export const executionEnvironment = 'bare';
export const Constants = {
  expoConfig,
  executionEnvironment,
};
