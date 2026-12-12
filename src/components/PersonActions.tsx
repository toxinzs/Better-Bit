import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { FadeInUp } from "../motion";
import { ActionCategory, ActionDef } from "../engine/interactions";
import { colors, fonts, fontSize, radii, spacing } from "../theme";

// The grid of things you can do with a person, grouped by what you want to do. Shared by the
// person page; the engine decides what's available (engine/interactions.ts actionsFor).

export const CAT_ORDER: ActionCategory[] = ["Connect", "Parenting", "Outings", "Money", "Romance", "Secret", "Conflict", "Remember"];
// colour is only ever a small dot: what kind of thing this is
export const CAT_COLOR: Record<ActionCategory, string> = {
  Connect: colors.sky, Outings: colors.primary, Money: colors.mint, Romance: colors.rose, Secret: colors.love, Parenting: colors.sky, Conflict: colors.ember, Remember: colors.textSecondary,
};

export default function PersonActions({ actions, onPress }: { actions: ActionDef[]; onPress: (a: ActionDef) => void }) {
  return (
    <View>
      {CAT_ORDER.map((cat) => {
        const list = actions.filter((a) => a.cat === cat);
        if (list.length === 0) return null;
        return (
          <View key={cat} style={styles.section}>
            <View style={styles.catRow}>
              <View style={[styles.catDot, { backgroundColor: CAT_COLOR[cat] }]} />
              <Text style={styles.sectionTitle}>{cat.toUpperCase()}</Text>
            </View>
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

function ActionButton({ a, onPress }: { a: ActionDef; color?: string; onPress: () => void }) {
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
      style={[styles.action, dim && { opacity: 0.45 }]}
    >
      <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={17} color={dim ? colors.textMuted : colors.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={styles.actionLabel} numberOfLines={2}>{a.label}</Text>
        {locked && a.reason ? <Text style={styles.actionHint} numberOfLines={2}>{a.reason}</Text> : null}
        {!locked && a.cap > 1 ? (
          <View style={styles.pips}>
            {Array.from({ length: Math.min(a.cap, 5) }).map((_, i) => (
              <View key={i} style={[styles.pip, { backgroundColor: i < a.used ? colors.primary : colors.track }]} />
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
  catRow: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 7 },
  catDot: { width: 6, height: 6, borderRadius: 3 },
  sectionTitle: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: 10, letterSpacing: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  cell: { width: "48.5%" },
  action: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.hairline, borderRadius: radii.md + 2, paddingVertical: spacing.sm + 3, paddingHorizontal: spacing.md, minHeight: 50 },
  actionLabel: { color: colors.textPrimary, fontFamily: fonts.semiBold, fontSize: fontSize.md },
  actionHint: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 10, marginTop: 1 },
  pips: { flexDirection: "row", gap: 3, marginTop: 4 },
  pip: { width: 12, height: 2, borderRadius: 1 },
});
