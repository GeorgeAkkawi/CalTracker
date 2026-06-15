import { Platform } from 'react-native';

// Steel-blue accent, off-white light background
export const Colors = {
  primary:       '#3F93B8',
  primaryLight:  '#51A3C7',
  primaryDark:   '#2E769B',
  background:    '#F5F4F1',  // warm off-white
  surface:       '#FFFFFF',  // white cards
  surfaceHigh:   '#EEEDF0',  // light gray for inputs / elevated surfaces
  text:          '#1A1A1C',  // near-black
  textSecondary: '#6E6E76',  // medium gray
  border:        '#DDE0E8',  // light gray-blue
  error:         '#EF5350',
  warning:       '#51A3C7',
  success:       '#3F93B8',
  tabBar:        '#FFFFFF',
  tabBarActive:  '#3F93B8',
  tabBarInactive:'#9898A0',
};

// Macro colours — tuned for visibility on light backgrounds
export const MacroColors = {
  protein: '#3A9FC7',  // medium steel blue
  carbs:   '#14A8BC',  // medium teal-cyan
  fat:     '#2E72A8',  // deep steel blue
};

export const Spacing = {
  xs:  4,
  sm:  8,
  md:  16,
  lg:  24,
  xl:  32,
  xxl: 48,
};

export const FontSize = {
  xs:      11,
  sm:      13,
  md:      15,
  lg:      17,
  xl:      20,
  xxl:     24,
  display: 32,
};

// Tighter than before — higher-end feel
export const BorderRadius = {
  sm:   4,
  md:   8,
  lg:   12,
  full: 9999,
};

// Luxury serif for display/heading text
export const DisplayFont = Platform.select({
  ios:     'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
}) as string;
