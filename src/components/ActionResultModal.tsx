import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors, fonts, fontSize, radii, spacing } from "../theme";
import ModalBase from "./ModalBase";
import { FadeInUp } from "../motion";
import type { ChangeChip } from "../state/gameStore";

// The generic "here's what happened" popup - shown after any action that
// pushed new lines to the year's log, instead of the player having to go
// check the Life tab to see what an action actually did. See
// gameStore.ts's applyToCharacter()/applyChained() for how this gets filled.
export default function ActionResultModal({ lines, onClose, changes, more }: { lines: string[]; onClose: () => void; changes?: ChangeChip[]; more?: boolean }) {
  return (
    <ModalBase icon="checkmark-circle" iconColor={colors.primary}>
      {lines.map((line, i) => (
        <FadeInUp key={i} delay={180 + i * 120} distance={8}>
          <Text style={styles.text}>{line}</Text>
        </FadeInUp>
      ))}
      {changes && changes.length > 0 ? (
        <FadeInUp delay={260 + lines.length * 120} distance={6}>
          <View style={styles.chips}>
            {changes.map((ch, i) => (
              <View key={i} style={styles.chip}>
                <View style={[styles.chipDot, { backgroundColor: ch.good ? colors.mint : colors.ember }]} />
                <Text style={styles.chipLabel}>{ch.label}</Text>
                <Text style={[styles.chipDelta, { color: ch.good ? colors.mint : colors.ember }]}>{ch.delta}</Text>
              </View>
            ))}
          </View>
        </FadeInUp>
      ) : null}
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.closeBtn} onPress={onClose}>
        <Text style={styles.closeText}>{more ? "Continue" : "Got it"}</Text>
      </TouchableOpacity>
    </ModalBase>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2, marginBottom: spacing.xs },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipLabel: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.sm },
  chipDelta: { fontFamily: fonts.semiBold, fontSize: fontSize.sm },
  text: {
    color: colors.textPrimary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.lg,
    lineHeight: 24,
    marginBottom: spacing.sm,
  },
  closeBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  closeText: {
    color: colors.primaryText,
    fontFamily: fonts.bold,
    fontSize: fontSize.base,
  },
});
