import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { FadeInUp } from "../motion";
import { ActionCategory, ActionDef } from "../engine/interactions";
import { colors, fonts, fontSize, radii, spacing } from "../theme";

// The grid of things you can do with a person, grouped by what you want to do. Shared by the
// person page; the engine decides what's available (engine/interactions.ts actionsFor).

export const CAT_ORDER: ActionCategory[] = ["Connect", "Parenting", "Outings", "Money", "Romance", "Conflict", "Remember"];
export const CAT_COLOR: Record<ActionCategory, string> = {
  Connect: colors.smarts, Outings: colors.happiness, Money: colors.primary, Romance: colors.love, Parenting: colors.smarts, Conflict: colors.danger, Remember: colors.looks,
};

export default function PersonActions({ actions, onPress }: { actions: ActionDef[]; onPress: (a: ActionDef) => void }) {
  return (
    <View>
      {CAT_ORDER.map((cat) => {
        const list = actions.filter((a) => a.cat === cat);
        if (list.length === 0) return null;
        return (
          <View key={cat} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: CAT_COLOR[cat] }]}>{cat.toUpperCase()}</Text>
            <View style={styles.grid}>
              {list.map((a, i) => (
                <FadeInUp key={a.key} delay={Math.min(i, 6) * 40} distance={6} style={styles.cell}>
                  <ActionButton a={a} color={CAT_COLOR[cat]} onPress={() => onPress(a)} />
                </FadeInUp>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function ActionButton({ a, color, onPress }: { a: ActionDef; color: string; onPress: () => void }) {
  const locked = a.state === "locked";
  const capped = a.state === "capped";
  const dim = locked || capped;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={a.label}
      accessibilityState={{ disabled: dim }}
      activeOpacity={0.7}
      disabled={dim}
      onPress={onPress}
      style={[styles.action, { borderColor: dim ? colors.border : color + "55" }, dim && { opacity: 0.5 }]}
    >
      <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={18} color={dim ? colors.textMuted : color} />
      <View style={{ flex: 1 }}>
        <Text style={styles.actionLabel} numberOfLines={2}>{a.label}</Text>
        {locked && a.reason ? <Text style={styles.actionHint} numberOfLines={2}>{a.reason}</Text> : null}
        {!locked && a.cap > 1 ? (
          <View style={styles.pips}>
            {Array.from({ length: Math.min(a.cap, 5) }).map((_, i) => (
              <View key={i} style={[styles.pip, { backgroundColor: i < a.used ? color : colors.border }]} />
            ))}
          </View>
        ) : null}
        {capped ? <Text style={styles.actionHint}>Enough for this year</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.md },
  sectionTitle: { fontFamily: fonts.extraBold, fontSize: fontSize.xs, letterSpacing: 1, marginBottom: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  cell: { width: "48.5%" },
  action: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderRadius: radii.md, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.sm + 2, minHeight: 46 },
  actionLabel: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md },
  actionHint: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: 10, marginTop: 1 },
  pips: { flexDirection: "row", gap: 3, marginTop: 3 },
  pip: { width: 12, height: 4, borderRadius: 2 },
});
