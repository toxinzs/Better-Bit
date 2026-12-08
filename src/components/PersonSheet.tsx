import React, { useEffect, useRef } from "react";
import { Animated, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Character, Relationship } from "../types";
import ModalBase from "./ModalBase";
import Chip from "./Chip";
import { PersonAvatar } from "./Avatar";
import { FadeInUp } from "../motion";
import { ActionCategory, ActionDef, ActionKey, actionsFor } from "../engine/interactions";
import { ageOf, healthWord, jobLine } from "../engine/people";
import { bracketOf } from "../engine/kids";
import { standing } from "../engine/personMemory";
import { colors, fonts, fontSize, radii, spacing } from "../theme";

const TYPE_LABEL: Record<string, string> = {
  mother: "Mother", father: "Father", sibling: "Sibling", friend: "Friend", partner: "Partner",
  child: "Child", ex: "Ex", classmate: "Classmate", teacher: "Teacher", coworker: "Coworker", grandchild: "Grandchild",
};

const CAT_ORDER: ActionCategory[] = ["Connect", "Parenting", "Outings", "Money", "Romance", "Conflict", "Remember"];
const CAT_COLOR: Record<ActionCategory, string> = {
  Connect: colors.smarts, Outings: colors.happiness, Money: colors.primary, Romance: colors.love, Parenting: colors.smarts, Conflict: colors.danger, Remember: colors.looks,
};

function levelColor(level: number): string {
  if (level < 35) return colors.danger;
  if (level < 65) return colors.happiness;
  return colors.primary;
}

export default function PersonSheet({
  character,
  rel,
  onClose,
  onAction,
  onMoney,
  onMessages,
}: {
  character: Character;
  rel: Relationship;
  onClose: () => void;
  onAction: (key: ActionKey) => void;
  onMoney: (kind: "giveMoney" | "askMoney") => void;
  onMessages: () => void;
}) {
  const { height } = useWindowDimensions();
  const actions = actionsFor(character, rel);
  const lc = levelColor(rel.level);

  const bar = useRef(new Animated.Value(rel.level)).current;
  useEffect(() => {
    Animated.timing(bar, { toValue: rel.level, duration: 500, useNativeDriver: false }).start();
  }, [rel.level, bar]);

  const ledger = rel.ledger ?? 0;
  const age = ageOf(character, rel);
  const isMinor = age < 18;

  const press = (a: ActionDef) => {
    if (a.state !== "available") return;
    if (a.key === "giveMoney" || a.key === "askMoney") onMoney(a.key);
    else onAction(a.key);
  };

  return (
    <ModalBase cardStyle={styles.card}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" style={styles.close} onPress={onClose}>
        <Ionicons name="close" size={20} color={colors.textSecondary} />
      </TouchableOpacity>
      <ScrollView style={{ maxHeight: height * 0.78 }} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={[styles.avatarRing, { borderColor: lc }]}>
            <PersonAvatar name={rel.name} id={rel.id} type={rel.type} gender={rel.gender} region={character.originRegion} age={ageOf(character, rel)} size={68} />
          </View>
          <Text style={styles.name} numberOfLines={2}>{rel.name}</Text>
          <Text style={styles.sub}>
            {TYPE_LABEL[rel.type] ?? rel.type} · {rel.alive ? jobLine(character, rel) : `died at ${ageOf(character, rel)}`}
          </Text>
          {!rel.alive ? (
            <Text style={styles.memorial}>
              {rel.causeOfDeath ? `Of ${rel.causeOfDeath}. ` : ""}
              {rel.funeral ? rel.funeral[0].toUpperCase() + rel.funeral.slice(1) + "." : ""}
            </Text>
          ) : null}
          <View style={styles.chips}>
            {!rel.alive ? <Chip label="IN MEMORY" color={colors.textSecondary} /> : null}
            {rel.alive ? <Chip label={healthWord(rel.health).toUpperCase()} color={(rel.health ?? 80) >= 50 ? colors.health : colors.danger} /> : null}
            {rel.alive && rel.order && rel.order.untilAge > character.age ? <Chip label="ORDER IN EFFECT" color={colors.danger} /> : null}
            {rel.alive && (rel.type === "child" || rel.type === "grandchild") ? (
              <Chip label={rel.gender === "male" ? "BOY" : rel.gender === "female" ? "GIRL" : "NONBINARY"} color={colors.looks} />
            ) : null}
            {rel.alive && rel.type === "child" && rel.status !== "placed" && ageOf(character, rel) < 18 ? (
              <Chip label={bracketOf(ageOf(character, rel)).toUpperCase()} color={colors.smarts} />
            ) : null}
            {rel.alive && rel.blocked ? <Chip label="BLOCKED" color={colors.danger} /> : null}
            {rel.alive && rel.rival ? <Chip label="RIVAL" color={colors.danger} /> : null}
            {rel.alive && rel.goal?.help === "backed" ? <Chip label="YOU BACK THEM" color={colors.primary} /> : null}
            {rel.married ? <Chip label="MARRIED" color={colors.love} /> : rel.engaged ? <Chip label="ENGAGED" color={colors.love} /> : null}
            {rel.type === "partner" && isMinor ? <Chip label="DATING" color={colors.love} /> : null}
            {(rel.traits ?? []).slice(0, 2).map((t) => (
              <Chip key={t} label={t.toUpperCase()} color={colors.textSecondary} />
            ))}
          </View>
        </View>

        {rel.alive ? (
          <>
            <View style={styles.levelRow}>
              <Text style={styles.levelLabel}>Bond</Text>
              <Text style={[styles.levelNum, { color: lc }]}>{Math.round(rel.level)}</Text>
            </View>
            <View style={styles.track}>
              <Animated.View
                style={[styles.fill, { backgroundColor: lc, width: bar.interpolate({ inputRange: [0, 100], outputRange: ["2%", "100%"] }) }]}
              />
            </View>
          </>
        ) : null}
        {ledger !== 0 && (
          <Text style={[styles.ledger, { color: ledger < 0 ? colors.danger : colors.primary }]}>
            {ledger < 0 ? `You owe them $${Math.round(-ledger).toLocaleString()}` : `They owe you $${Math.round(ledger).toLocaleString()}`}
          </Text>
        )}

        {rel.alive && (rel.goal || rel.rival || (rel.mem ?? []).some((m) => !m.used)) ? (
          <View style={styles.mind}>
            <Text style={[styles.sectionTitle, { color: colors.gold }]}>ON THEIR MIND</Text>
            {rel.goal ? (
              <View style={styles.mindRow}>
                <Ionicons name="flag" size={13} color={colors.smarts} />
                <Text style={styles.mindText}>
                  Working towards: {rel.goal.text}
                  {rel.goal.stake ? ` (you put in $${rel.goal.stake.toLocaleString()})` : ""}
                </Text>
              </View>
            ) : null}
            {rel.rival ? (
              <View style={styles.mindRow}>
                <Ionicons name="flash" size={13} color={colors.danger} />
                <Text style={styles.mindText}>{rel.rival.why}</Text>
              </View>
            ) : null}
            {[...(rel.mem ?? [])]
              .filter((m) => !m.used && Math.abs(m.w) >= 1)
              .sort((a, b) => Math.abs(b.w) - Math.abs(a.w))
              .slice(0, 3)
              .map((m) => (
                <View key={m.kind + m.age} style={styles.mindRow}>
                  <Ionicons name={m.w > 0 ? "heart" : "sad"} size={13} color={m.w > 0 ? colors.primary : colors.danger} />
                  <Text style={styles.mindText}>
                    {m.text} <Text style={styles.mindAge}>(age {m.age})</Text>
                  </Text>
                </View>
              ))}
            {Math.abs(standing(rel)) >= 3 ? (
              <Text style={[styles.mindNote, { color: standing(rel) > 0 ? colors.primary : colors.danger }]}>
                {standing(rel) > 0 ? "They think well of you. It'd take a lot to change that." : "They haven't forgotten. It colours how they see you."}
              </Text>
            ) : null}
          </View>
        ) : null}

        {CAT_ORDER.map((cat) => {
          const list = actions.filter((a) => a.cat === cat);
          if (list.length === 0) return null;
          return (
            <View key={cat} style={styles.section}>
              <Text style={[styles.sectionTitle, { color: CAT_COLOR[cat] }]}>{cat.toUpperCase()}</Text>
              <View style={styles.grid}>
                {list.map((a, i) => (
                  <FadeInUp key={a.key} delay={Math.min(i, 6) * 40} distance={6} style={styles.cell}>
                    <ActionButton a={a} color={CAT_COLOR[cat]} onPress={() => press(a)} />
                  </FadeInUp>
                ))}
              </View>
            </View>
          );
        })}

        {rel.alive ? (
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.messages} onPress={onMessages}>
            <Ionicons name="chatbubble-ellipses" size={16} color={colors.textPrimary} />
            <Text style={styles.messagesText}>Messages</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </ModalBase>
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
      style={[styles.action, { borderColor: dim ? colors.border : color + "66" }, dim && { opacity: 0.45 }]}
      onPress={onPress}
    >
      <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={18} color={dim ? colors.textMuted : color} />
      <View style={{ flex: 1 }}>
        <Text style={styles.actionLabel} numberOfLines={1}>{a.label}</Text>
        {locked ? (
          <Text style={styles.actionHint} numberOfLines={1}>{a.reason}</Text>
        ) : a.cap > 1 ? (
          <View style={styles.pips}>
            {Array.from({ length: a.cap }).map((_, i) => (
              <View key={i} style={[styles.pip, { backgroundColor: i < a.used ? color : colors.border }]} />
            ))}
          </View>
        ) : capped ? (
          <Text style={styles.actionHint}>Done this year</Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, maxWidth: 440 },
  close: { position: "absolute", top: 10, right: 10, zIndex: 5, padding: 6 },
  hero: { alignItems: "center", marginBottom: spacing.md, paddingTop: spacing.xs },
  avatarRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    backgroundColor: colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  name: { color: colors.textPrimary, fontFamily: fonts.extraBold, fontSize: fontSize.xl, marginTop: spacing.sm, textAlign: "center" },
  sub: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.md, marginTop: 2 },
  memorial: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.sm, marginTop: 2, textAlign: "center" },
  chips: { flexDirection: "row", gap: 6, flexWrap: "wrap", justifyContent: "center", marginTop: spacing.sm },
  levelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  levelLabel: { color: colors.textSecondary, fontFamily: fonts.bold, fontSize: fontSize.sm, letterSpacing: 0.5 },
  levelNum: { fontFamily: fonts.extraBold, fontSize: fontSize.lg },
  track: { height: 8, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised, overflow: "hidden", marginTop: 2 },
  fill: { height: "100%", borderRadius: radii.pill },
  ledger: { fontFamily: fonts.bold, fontSize: fontSize.sm, marginTop: 6, textAlign: "center" },
  mind: { marginTop: spacing.md, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.surfaceRaised, gap: 6 },
  mindRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  mindText: { flex: 1, color: colors.textPrimary, fontFamily: fonts.semiBold, fontSize: fontSize.sm },
  mindAge: { color: colors.textMuted, fontFamily: fonts.regular },
  mindNote: { fontFamily: fonts.bold, fontSize: fontSize.xs, marginTop: 2 },
  section: { marginTop: spacing.md },
  sectionTitle: { fontFamily: fonts.extraBold, fontSize: fontSize.xs, letterSpacing: 1, marginBottom: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  cell: { width: "48.5%" },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    minHeight: 46,
  },
  actionLabel: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md },
  actionHint: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: 10, marginTop: 1 },
  pips: { flexDirection: "row", gap: 3, marginTop: 3 },
  pip: { width: 12, height: 4, borderRadius: 2 },
  messages: {
    marginTop: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
    paddingVertical: spacing.sm + 2,
  },
  messagesText: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md },
});
