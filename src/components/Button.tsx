import React, { useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, fontSize, radii, slipShadow, spacing } from "../theme";

type Variant = "primary" | "secondary" | "danger" | "ghost";

// Primary is a paper slip with an amber hard shadow: the only solid thing on a screen. Everything
// else is quiet (a hairline outline, or plain text), so there is one obvious action.
export default function Button({
  label,
  icon,
  variant = "secondary",
  size = "md",
  disabled = false,
  onPress,
  style,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  onPress: () => void;
  style?: ViewStyle;
}) {
  const sizeStyle = SIZE_STYLES[size];
  const move = useRef(new Animated.Value(0)).current;
  const pressIn = () => Animated.timing(move, { toValue: 1, duration: 70, useNativeDriver: true }).start();
  const pressOut = () => Animated.spring(move, { toValue: 0, friction: 6, useNativeDriver: true }).start();

  // the paper slip: cream, ink text, the amber hard shadow. Everything else is quiet.
  const fg = variant === "primary" ? colors.ink : variant === "danger" ? colors.danger : variant === "ghost" ? colors.textSecondary : colors.textPrimary;
  const content = (
    <View style={[styles.row, sizeStyle.container]}>
      {icon && <Ionicons name={icon} size={sizeStyle.iconSize} color={variant === "secondary" ? colors.primary : fg} style={styles.icon} />}
      <Text style={[styles.label, sizeStyle.label, { color: fg }]}>{label}</Text>
    </View>
  );

  // pressing sinks the slip onto its shadow
  const t = { transform: [{ translateX: move.interpolate({ inputRange: [0, 1], outputRange: [0, variant === "primary" ? 2 : 0] }) }, { translateY: move.interpolate({ inputRange: [0, 1], outputRange: [0, variant === "primary" ? 3 : 1] }) }] };
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} onPressIn={pressIn} onPressOut={pressOut}>
      <Animated.View style={[t, disabled && styles.disabled, style]}>
        <View style={[styles.base, variant === "primary" && styles.primary, variant === "secondary" && styles.secondary, variant === "danger" && styles.danger, variant === "ghost" && styles.ghost]}>{content}</View>
      </Animated.View>
    </Pressable>
  );
}

const SIZE_STYLES = {
  sm: { container: { paddingVertical: 7, paddingHorizontal: spacing.md }, label: { fontSize: fontSize.sm }, iconSize: 14 },
  md: { container: { paddingVertical: 11, paddingHorizontal: spacing.lg }, label: { fontSize: fontSize.md + 1 }, iconSize: 16 },
  lg: { container: { paddingVertical: 15, paddingHorizontal: spacing.xl }, label: { fontSize: fontSize.lg }, iconSize: 19 },
};

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  base: { borderRadius: radii.md },
  primary: { backgroundColor: colors.paper, ...slipShadow, marginRight: 3, marginBottom: 4 },
  secondary: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.hairline },
  danger: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.danger + "88" },
  ghost: { backgroundColor: "transparent" },
  icon: { marginRight: 7 },
  label: { fontFamily: fonts.semiBold, letterSpacing: 0.2 },
  disabled: { opacity: 0.4 },
});
