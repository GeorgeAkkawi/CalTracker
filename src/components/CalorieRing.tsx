import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Colors, FontSize } from '../constants/theme';

interface Props {
  consumed: number;
  target: number;
  size?: number;
  strokeWidth?: number;
}

export default function CalorieRing({ consumed, target, size = 220, strokeWidth = 18 }: Props) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = target > 0 ? Math.min(consumed / target, 1) : 0;
  const dashOffset = circumference * (1 - progress);
  const center = size / 2;
  const remaining = Math.max(target - consumed, 0);
  const overBudget = consumed > target;

  const ringColor = overBudget
    ? Colors.error
    : progress > 0.9
    ? Colors.warning
    : Colors.primary;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {/* Background track */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={Colors.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Progress arc */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={ringColor}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          // SVG starts at 3 o'clock; rotate to 12 o'clock
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>

      {/* Center text */}
      <View style={styles.center}>
        {overBudget ? (
          <>
            <Text style={[styles.number, { color: Colors.error }]}>{consumed - target}</Text>
            <Text style={styles.label}>over</Text>
          </>
        ) : (
          <>
            <Text style={[styles.number, { color: ringColor }]}>{remaining}</Text>
            <Text style={styles.label}>remaining</Text>
          </>
        )}
        <Text style={styles.sub}>{consumed} / {target} kcal</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  number: { fontSize: FontSize.display, fontWeight: '800', lineHeight: 38 },
  label: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: -2 },
  sub: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 6 },
});
