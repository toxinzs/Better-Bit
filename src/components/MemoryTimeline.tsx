import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Character, Memory, MemoryCat } from "../types";
import { colors, fonts, fontSize, radii, spacing } from "../theme";

export const MEMORY_CATS: { key: MemoryCat; icon: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { key: "School", icon: "school", color: colors.smarts },
  { key: "Work", icon: "briefcase", color: colors.primary },
  { key: "Money", icon: "cash", color: colors.gold },
  { key: "Love", icon: "heart", color: colors.love },
  { key: "Family", icon: "people", color: colors.looks },
  { key: "Trouble", icon: "alert-circle", color: colors.danger },
  { key: "Health", icon: "medkit", color: colors.health },
  { key: "Fame", icon: "star", color: colors.happiness },
  { key: "World", icon: "earth", color: colors.teal },
];
export const catMeta = (cat: MemoryCat) => MEMORY_CATS.find((c) => c.key === cat) ?? MEMORY_CATS[0];

// A vertical timeline of turning points. An "echo" memory points back at the one that caused it
// ("because of …"), which is the whole idea: what you did then is why this is happening now.
export default function MemoryTimeline({ character, memories, compact }: { character: Character; memories: Memory[]; compact?: boolean }) {
  const all = character.memories ?? [];
  const byId = new Map(all.map((m) => [m.id, m]));
  if (memories.length === 0) return null;
  return (
    <View>
      {memories.map((m, i) => {
        const meta = catMeta(m.cat);
        const cause = m.cause ? byId.get(m.cause) : undefined;
        const last = i === memories.length - 1;
        return (
          <View key={m.id} style={styles.row}>
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: meta.color + "33", borderColor: meta.color }]}>
                <Ionicons name={meta.icon} size={compact ? 11 : 13} color={meta.color} />
              </View>
              {!last && <View style={styles.line} />}
            </View>
            <View style={[styles.body, last && { paddingBottom: 0 }]}>
              <Text style={styles.age}>
                Age {m.age}
                {m.echo ? <Text style={[styles.echoTag, { color: meta.color }]}>  ·  came back to you</Text> : null}
              </Text>
              <Text style={styles.text}>{m.text}</Text>
              {cause ? (
                <View style={styles.cause}>
                  <Ionicons name="return-down-forward" size={12} color={colors.textMuted} />
                  <Text style={styles.causeText}>because of: {cause.text} (age {cause.age})</Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.md },
  rail: { alignItems: "center", width: 26 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2, borderRadius: 1 },
  body: { flex: 1, paddingBottom: spacing.lg },
  age: { fontFamily: fonts.bold, fontSize: fontSize.xs, color: colors.textMuted, letterSpacing: 0.4 },
  echoTag: { fontFamily: fonts.bold, fontSize: fontSize.xs },
  text: { fontFamily: fonts.regular, fontSize: fontSize.md, color: colors.textPrimary, marginTop: 1 },
  cause: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.sm, backgroundColor: colors.surfaceRaised, alignSelf: "flex-start" },
  causeText: { fontFamily: fonts.regular, fontSize: fontSize.xs, color: colors.textSecondary },
});
