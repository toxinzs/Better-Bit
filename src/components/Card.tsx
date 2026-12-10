import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";
import { colors, radii, shadow, spacing } from "../theme";
import GradientBg from "./GradientBg";

let n = 0;

// The one surface everything sits on: a top-lit gradient, a hairline edge, a soft wide shadow.
// `flat` drops the shadow for cards nested inside other cards.
const LAYOUT = ["flex", "flexGrow", "flexShrink", "flexBasis", "width", "minWidth", "maxWidth", "alignSelf", "margin", "marginTop", "marginBottom", "marginLeft", "marginRight", "marginHorizontal", "marginVertical", "position", "top", "left", "right", "bottom", "zIndex"];

export default function Card({ children, style, flat = false }: { children: React.ReactNode; style?: ViewStyle; flat?: boolean }) {
  const id = React.useRef(`card${n++}`).current;
  const flat_ = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  Object.keys(flat_).forEach((k) => (LAYOUT.includes(k) ? (outer[k] = flat_[k]) : (inner[k] = flat_[k])));
  return (
    <View style={[styles.shell, !flat && shadow, outer as ViewStyle]}>
      <GradientBg id={id} from={colors.cardHi} to={colors.surface} radius={radii.lg} vertical style={[styles.card, inner as ViewStyle]}>
        <View style={styles.edge} pointerEvents="none" />
        {children}
      </GradientBg>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    marginBottom: spacing.md,
    borderRadius: radii.lg,
  },
  card: {
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  // the thin bright line along the top edge that makes a panel look lit from above
  edge: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: colors.mode === "dark" ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.9)",
  },
});
