import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import { colors, radii, spacing } from "../theme";

// A quiet panel: a slightly lifted night colour with a hairline edge, sitting flat. It is
// deliberately not the star of any screen (the numbers, the scene and the paper slips are).
// `flat` is kept for older call sites that nest a card in a card.
export default function Card({ children, style, flat = false }: { children: React.ReactNode; style?: ViewStyle; flat?: boolean }) {
  return <View style={[styles.card, flat && styles.nested, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.md,
    borderRadius: radii.lg,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  nested: { backgroundColor: colors.glass },
});
