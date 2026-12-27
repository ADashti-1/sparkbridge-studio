export type ControlWidgetType =
  | 'joystick'
  | 'dpad'
  | 'button'
  | 'toggle'
  | 'slider'
  | 'rgb'
  | 'tilt';

export type DisplayWidgetType =
  | 'led'
  | 'gauge'
  | 'graph'
  | 'log'
  | 'led-matrix-12x8'
  | 'game-canvas';

export type WidgetType = ControlWidgetType | DisplayWidgetType;

export interface WidgetLayout {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BaseWidgetSchema {
  id: string;
  type: WidgetType;
  label: string;
  channelId: number;
  layout: WidgetLayout;
  color?: string;
}

export interface JoystickWidget extends BaseWidgetSchema {
  type: 'joystick';
  deadzone?: number;
  autoCenter?: boolean;
  rateHz?: number;
}

export interface DpadWidget extends BaseWidgetSchema {
  type: 'dpad';
  allowDiagonals?: boolean;
}

export interface ButtonWidget extends BaseWidgetSchema {
  type: 'button';
  momentary?: boolean;
  pin?: number;
}

export interface ToggleWidget extends BaseWidgetSchema {
  type: 'toggle';
  defaultValue?: boolean;
  pin?: number;
}

export interface SliderWidget extends BaseWidgetSchema {
  type: 'slider';
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  unit?: string;
  pin?: number;
}

export interface RgbWidget extends BaseWidgetSchema {
  type: 'rgb';
  defaultColor?: [number, number, number];
}

export interface TiltWidget extends BaseWidgetSchema {
  type: 'tilt';
  sensitivity?: number;
}

export interface LedWidget extends BaseWidgetSchema {
  type: 'led';
  onColor?: string;
}

export interface GaugeWidget extends BaseWidgetSchema {
  type: 'gauge';
  min: number;
  max: number;
  unit?: string;
}

export interface GraphWidget extends BaseWidgetSchema {
  type: 'graph';
  min?: number;
  max?: number;
  maxSamples?: number;
  unit?: string;
}

export interface LogWidget extends BaseWidgetSchema {
  type: 'log';
  maxLines?: number;
}

export interface LedMatrix12x8Widget extends BaseWidgetSchema {
  type: 'led-matrix-12x8';
  width: 12;
  height: 8;
  interactive?: boolean;
  mirrorHardware?: boolean;
}

export interface GameCanvasWidget extends BaseWidgetSchema {
  type: 'game-canvas';
  game: 'pong' | 'space-dodger';
  width?: number;
  height?: number;
}

export type WidgetSchema =
  | JoystickWidget
  | DpadWidget
  | ButtonWidget
  | ToggleWidget
  | SliderWidget
  | RgbWidget
  | TiltWidget
  | LedWidget
  | GaugeWidget
  | GraphWidget
  | LogWidget
  | LedMatrix12x8Widget
  | GameCanvasWidget;

export const CONTROL_WIDGET_TYPES: ControlWidgetType[] = [
  'joystick',
  'dpad',
  'button',
  'toggle',
  'slider',
  'rgb',
  'tilt',
];

export const DISPLAY_WIDGET_TYPES: DisplayWidgetType[] = [
  'led',
  'gauge',
  'graph',
  'log',
  'led-matrix-12x8',
  'game-canvas',
];

export function isControlWidget(widget: WidgetSchema): boolean {
  return (CONTROL_WIDGET_TYPES as string[]).includes(widget.type);
}

export function isDisplayWidget(widget: WidgetSchema): boolean {
  return (DISPLAY_WIDGET_TYPES as string[]).includes(widget.type);
}
