import React, { useEffect, useRef, useMemo } from 'react';
import { Animated, StyleSheet, View, Dimensions, Text } from 'react-native';

const { width: SW, height: SH } = Dimensions.get('window');
const PARTICLE_COUNT = 24;
const COLORS = ['#4CAF50', '#FF7043', '#42A5F5', '#FFA726', '#AB47BC', '#EC407A', '#26C6DA', '#FFEE58'];

interface Particle {
  angle: number;
  distance: number;
  color: string;
  size: number;
}

interface Props {
  visible: boolean;
  onComplete: () => void;
}

export default function CelebrationOverlay({ visible, onComplete }: Props) {
  const particles = useMemo<Particle[]>(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        angle: (i / PARTICLE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.4,
        distance: 90 + Math.random() * 130,
        color: COLORS[i % COLORS.length],
        size: 7 + Math.random() * 7,
      })),
    [],
  );

  const animValues = useRef(
    particles.map(() => ({
      tx: new Animated.Value(0),
      ty: new Animated.Value(0),
      opacity: new Animated.Value(0),
      scale: new Animated.Value(0),
    })),
  ).current;

  const checkScale = useRef(new Animated.Value(0)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;
  const bgOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    // Reset
    animValues.forEach((v) => {
      v.tx.setValue(0);
      v.ty.setValue(0);
      v.opacity.setValue(1);
      v.scale.setValue(1);
    });
    checkScale.setValue(0);
    checkOpacity.setValue(1);
    bgOpacity.setValue(0.35);

    // Particles explode outward
    const particleAnims = animValues.map((v, i) => {
      const p = particles[i];
      return Animated.parallel([
        Animated.timing(v.tx, {
          toValue: Math.cos(p.angle) * p.distance,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(v.ty, {
          toValue: Math.sin(p.angle) * p.distance - 40,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(500),
          Animated.timing(v.opacity, { toValue: 0, duration: 400, useNativeDriver: true }),
        ]),
      ]);
    });

    // Checkmark pops in then fades
    const checkAnim = Animated.sequence([
      Animated.spring(checkScale, { toValue: 1, tension: 180, friction: 8, useNativeDriver: true }),
      Animated.delay(700),
      Animated.parallel([
        Animated.timing(checkOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
        Animated.timing(bgOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]),
    ]);

    Animated.parallel([...particleAnims, checkAnim]).start(() => onComplete());
  }, [visible]);

  if (!visible) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Dim background */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.bg, { opacity: bgOpacity }]} />

      {/* Confetti particles */}
      <View style={styles.origin}>
        {animValues.map((v, i) => (
          <Animated.View
            key={i}
            style={[
              styles.particle,
              {
                width: particles[i].size,
                height: particles[i].size,
                borderRadius: particles[i].size / 2,
                backgroundColor: particles[i].color,
                opacity: v.opacity,
                transform: [{ translateX: v.tx }, { translateY: v.ty }, { scale: v.scale }],
              },
            ]}
          />
        ))}
      </View>

      {/* Checkmark */}
      <Animated.View
        style={[
          styles.checkContainer,
          { opacity: checkOpacity, transform: [{ scale: checkScale }] },
        ]}
      >
        <Text style={styles.check}>✓</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { backgroundColor: '#000' },
  origin: {
    position: 'absolute',
    bottom: 120,
    left: SW / 2,
    top: SH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  particle: { position: 'absolute' },
  checkContainer: {
    position: 'absolute',
    top: SH / 2 - 60,
    left: SW / 2 - 60,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#4CAF50',
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: { fontSize: 64, color: '#fff', fontWeight: '700' },
});
