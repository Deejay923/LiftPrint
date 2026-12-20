import type { ComponentType } from 'react';

import type { IconProps } from 'phosphor-react-native';
// One import per icon: the package barrel pulls in all ~1,500 icons (~8 MB).
import { BarbellIcon as Barbell } from 'phosphor-react-native/src/icons/Barbell';
import { CalculatorIcon as Calculator } from 'phosphor-react-native/src/icons/Calculator';
import { CalendarCheckIcon as CalendarCheck } from 'phosphor-react-native/src/icons/CalendarCheck';
import { CaretDownIcon as CaretDown } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretUpIcon as CaretUp } from 'phosphor-react-native/src/icons/CaretUp';
import { ChartBarIcon as ChartBar } from 'phosphor-react-native/src/icons/ChartBar';
import { CheckCircleIcon as CheckCircle } from 'phosphor-react-native/src/icons/CheckCircle';
import { CircleIcon as Circle } from 'phosphor-react-native/src/icons/Circle';
import { ForkKnifeIcon as ForkKnife } from 'phosphor-react-native/src/icons/ForkKnife';
import { GearIcon as Gear } from 'phosphor-react-native/src/icons/Gear';
import { HeartbeatIcon as Heartbeat } from 'phosphor-react-native/src/icons/Heartbeat';
import { TimerIcon as Timer } from 'phosphor-react-native/src/icons/Timer';

const ICONS = {
  today: CalendarCheck,
  workout: Barbell,
  food: ForkKnife,
  health: Heartbeat,
  progress: ChartBar,
  timer: Timer,
  up: CaretUp,
  down: CaretDown,
  check: CheckCircle,
  circle: Circle,
  calculator: Calculator,
  settings: Gear,
} satisfies Record<string, ComponentType<IconProps>>;

export type IconName = keyof typeof ICONS;

/** The app's icons (Phosphor). Screens use this and never import Phosphor directly. */
export function Icon({
  name,
  size = 24,
  color,
  filled,
}: {
  name: IconName;
  size?: number;
  color: string;
  /** Fill weight, e.g. the active tab. */
  filled?: boolean;
}) {
  const Glyph = ICONS[name];
  return <Glyph size={size} color={color} weight={filled ? 'fill' : 'regular'} />;
}
