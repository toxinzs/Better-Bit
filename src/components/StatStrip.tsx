import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Stats } from "../types";
import { CountUp, FloatingDelta, Pop } from "../motion";
import { colors, fonts, spacing } from "../theme";
import { settings } from "../settings";

const META: { key: keyof Stats; label: string }[] = [
  { key: "health", label: "Health" },
  { key: "happiness", label: "Happy" },
  { key: "smarts", label: "Smarts" },
  { key: "looks", label: "Looks" },
];

// The four core stats as hairline numerals: big thin figures over a one-pixel line with a lit
// fill. No boxes. A stat that drops low turns ember and breathes so it is noticed before it is a
// crisis.
export default function StatStrip({ stats, onPressStat }: { stats: Stats; onPressStat?: (key: keyof Stats) => void }) {
  return (
    <View style={styles.shell}>
      <View style={styles.wrap}>
        {META.map((m) => (
          <Meter key={m.key} label={m.label} value={stats[m.key]} onPress={onPressStat ? () => onPressStat(m.key) : undefined} />
        ))}
      </View>
    </View>
  );
}

function Meter({ label, value, onPress }: { onPress?: () => void; label: string; value: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const width = useRef(new Animated.Value(v)).current;

  useEffect(() => {
    Animated.timing(width, { toValue: v, duration: 450, useNativeDriver: false }).start();
  }, [v, width]);

  const low = v <= 25;
  const blink = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!low || settings.reduceMotion) {
      blink.setValue(1);
      return;
    }
    const loop = Animated.loop(Animated.sequence([Animated.timing(blink, { toValue: 0.35, duration: 650, useNativeDriver: false }), Animated.timing(blink, { toValue: 1, duration: 650, useNativeDriver: false })]));
    loop.start();
    return () => loop.stop();
  }, [low, blink]);

  const tone = low ? colors.ember : colors.primary;
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${label} details`} activeOpacity={0.7} disabled={!onPress} style={styles.meter} onPress={onPress}>
      <View>
        <Pop trigger={v} strength={1.2}>
          <CountUp value={v} prefix="" duration={600} style={[styles.value, low && { color: colors.ember }]} />
        </Pop>
        <FloatingDelta value={v} style={styles.delta} />
      </View>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: tone, opacity: blink, shadowColor: tone, width: width.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] }) }]} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  shell: { paddingHorizontal: spacing.xl, paddingBottom: spacing.sm },
  wrap: { flexDirection: "row", alignItems: "stretch", gap: spacing.lg },
  meter: { flex: 1 },
  value: { color: colors.textPrimary, fontFamily: fonts.light, fontSize: 26, lineHeight: 28, letterSpacing: -0.5 },
  label: { color: colors.textMuted, fontFamily: fonts.bold, fontSize: 9, letterSpacing: 1.8, textTransform: "uppercase", marginTop: 4, marginBottom: 6 },
  delta: { right: 0, top: -14, fontSize: 11 },
  track: { height: 1, backgroundColor: colors.track, overflow: "visible" },
  fill: { height: 3, marginTop: -1, borderRadius: 2, shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
});
