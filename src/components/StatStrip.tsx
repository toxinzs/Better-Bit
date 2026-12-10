import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stats } from "../types";
import { FloatingDelta, Pop } from "../motion";
import { colors, fonts, fontSize, radii, spacing } from "../theme";
import { settings } from "../settings";

const META: { key: keyof Stats; label: string; color: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "health", label: "Health", color: colors.health, icon: "heart" },
  { key: "happiness", label: "Happy", color: colors.happiness, icon: "happy" },
  { key: "smarts", label: "Smarts", color: colors.smarts, icon: "school" },
  { key: "looks", label: "Looks", color: colors.looks, icon: "sparkles" },
];

// The four core stats, always visible under the header on every tab - the
// same job BitLife's stat bars do, in about a third of the vertical space
// the old full-width StatBar card took.
export default function StatStrip({ stats, onPressStat }: { stats: Stats; onPressStat?: (key: keyof Stats) => void }) {
  return (
    <View style={styles.shell}>
      <View style={styles.wrap}>
        {META.map((m, i) => (
          <React.Fragment key={m.key}>
            {i > 0 ? <View style={styles.divider} /> : null}
            <Meter label={m.label} color={m.color} icon={m.icon} value={stats[m.key]} onPress={onPressStat ? () => onPressStat(m.key) : undefined} />
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

function Meter({
  label,
  color,
  icon,
  value,
  onPress,
}: {
  onPress?: () => void;
  label: string;
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
  value: number;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const width = useRef(new Animated.Value(v)).current;

  useEffect(() => {
    Animated.timing(width, { toValue: v, duration: 450, useNativeDriver: false }).start();
  }, [v, width]);

  // a low stat blinks so you notice before it's a crisis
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

  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${label} details`} activeOpacity={0.7} disabled={!onPress} style={styles.meter} onPress={onPress}>
      <View style={styles.topRow}>
        <Ionicons name={icon} size={13} color={low ? colors.danger : color} />
        <View>
          <Pop trigger={v} strength={1.25}>
            <Text style={styles.value}>{v}</Text>
          </Pop>
          <FloatingDelta value={v} style={styles.delta} />
        </View>
      </View>
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: low ? colors.danger : color, opacity: blink, width: width.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] }) },
          ]}
        />
      </View>
      <Text style={styles.label}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  shell: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  wrap: {
    flexDirection: "row",
    alignItems: "stretch",
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
  },
  divider: { width: 1, backgroundColor: colors.hairline, marginVertical: 4 },
  meter: { flex: 1, paddingHorizontal: spacing.md, gap: 4 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { color: colors.textMuted, fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase" },
  value: { color: colors.textPrimary, fontFamily: fonts.extraBold, fontSize: fontSize.lg + 1, letterSpacing: -0.3 },
  delta: { right: 0, top: -14, fontSize: 11 },
  track: { height: 4, borderRadius: radii.pill, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radii.pill },
});
