import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import { colors, radii, slipShadow, spacing } from "../theme";

// The paper slip: the one solid, light object in the look. Anything you read as a memory (a year
// in your diary), choose, or press is made of it. `raised` adds the amber hard shadow and is for the
// single thing a tap will do on a screen.
export default function Slip({ children, style, raised = false }: { children: React.ReactNode; style?: ViewStyle; raised?: boolean }) {
  return <View style={[styles.slip, raised && styles.raised, style]}>{children}</View>;
}

export const slipText = {
  ink: colors.ink,
  dim: colors.mode === "dark" ? "#7a6a52" : "#6b6150",
};

const styles = StyleSheet.create({
  slip: {
    backgroundColor: colors.paper,
    borderRadius: radii.md + 2,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.md,
    borderWidth: colors.mode === "light" ? 1 : 0,
    borderColor: "#d9cdb4",
  },
  raised: { ...slipShadow, marginRight: 3, marginBottom: 4 },
});
