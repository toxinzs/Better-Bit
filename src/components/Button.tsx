import React, { useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, fontSize, radii, spacing } from "../theme";
import GradientBg from "./GradientBg";

type Variant = "primary" | "secondary" | "danger" | "ghost";
let n = 0;

// Primary is the only filled button: a lit gradient with a coloured glow. Everything else is
// quiet - a tinted glass pill, an outline, or plain text - so a screen has one obvious action
// instead of a wall of coloured blocks.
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
  const scale = useRef(new Animated.Value(1)).current;
  const id = useRef(`btn${n++}`).current;
  const pressIn = () => Animated.spring(scale, { toValue: 0.96, friction: 6, useNativeDriver: true }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }).start();

  const fg = variant === "primary" ? colors.primaryText : variant === "danger" ? colors.danger : variant === "ghost" ? colors.textSecondary : colors.textPrimary;
  const content = (
    <View style={[styles.row, sizeStyle.container]}>
      {icon && <Ionicons name={icon} size={sizeStyle.iconSize} color={variant === "secondary" ? colors.primary : fg} style={styles.icon} />}
      <Text style={[styles.label, sizeStyle.label, { color: fg }]}>{label}</Text>
    </View>
  );

  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} onPressIn={pressIn} onPressOut={pressOut}>
      <Animated.View style={[{ transform: [{ scale }] }, disabled && styles.disabled, style]}>
        {variant === "primary" ? (
          <GradientBg id={id} from={colors.primary} to={colors.primaryDeep} radius={radii.md} vertical style={[styles.primary, { shadowColor: colors.primary }]}>
            <View style={styles.sheen} pointerEvents="none" />
            {content}
          </GradientBg>
        ) : (
          <View style={[styles.base, variant === "secondary" && styles.secondary, variant === "danger" && styles.danger, variant === "ghost" && styles.ghost]}>{content}</View>
        )}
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
  base: { borderRadius: radii.md, overflow: "hidden" },
  primary: {
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  sheen: { position: "absolute", top: 0, left: 0, right: 0, height: "46%", backgroundColor: "rgba(255,255,255,0.14)" },
  secondary: { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.hairline },
  danger: { backgroundColor: colors.dangerDark, borderWidth: 1, borderColor: colors.danger + "44" },
  ghost: { backgroundColor: "transparent" },
  icon: { marginRight: 7 },
  label: { fontFamily: fonts.bold, letterSpacing: 0.15 },
  disabled: { opacity: 0.4 },
});
