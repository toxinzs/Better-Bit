import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import Card from "../../components/Card";
import Chip from "../../components/Chip";
import { FadeInUp } from "../../motion";
import { PersonAvatar } from "../../components/Avatar";
import { Character, Relationship, RelationType, RegionKey } from "../../types";
import { lostTouch, sortPeople, stageOf } from "../../engine/bonds";
import type { SortKey } from "../../engine/bonds";
import { ageOf, jobLine } from "../../engine/people";
import { useNav } from "../../nav/navStore";
import MenuScreen from "../../nav/MenuScreen";
import { colors, fonts, fontSize, radii, spacing } from "../../theme";
import { tabStyles } from "./sharedStyles";

const RELATION_META: Record<string, { label: string; color: string }> = {
  mother: { label: "Mother", color: colors.looks },
  father: { label: "Father", color: colors.looks },
  sibling: { label: "Sibling", color: colors.looks },
  friend: { label: "Friend", color: colors.happiness },
  partner: { label: "Partner", color: colors.love },
  child: { label: "Child", color: colors.smarts },
  ex: { label: "Ex", color: colors.danger },
  classmate: { label: "Classmate", color: colors.smarts },
  coworker: { label: "Coworker", color: colors.smarts },
  grandchild: { label: "Grandchild", color: colors.smarts },
};

export const GROUPS: { key: string; title: string; icon: keyof typeof Ionicons.glyphMap; color: string; types: RelationType[] }[] = [
  { key: "partner", title: "Partner", icon: "heart", color: colors.love, types: ["partner"] },
  { key: "family", title: "Family", icon: "home", color: colors.looks, types: ["mother", "father", "sibling", "child", "grandchild"] },
  { key: "friends", title: "Friends", icon: "happy", color: colors.happiness, types: ["friend"] },
  { key: "classmates", title: "Classmates", icon: "school", color: colors.smarts, types: ["classmate"] },
  { key: "work", title: "Work", icon: "briefcase", color: colors.smarts, types: ["coworker"] },
  { key: "exes", title: "Exes", icon: "flame", color: colors.danger, types: ["ex"] },
];

function levelColor(level: number): string {
  if (level < 35) return colors.danger;
  if (level < 65) return colors.happiness;
  return colors.primary;
}

// One group of people (Family, Friends, Exes, Lost touch, In memory...) as a drill-down
// list; tapping a person opens their page.
const SORTS: { key: SortKey; label: string }[] = [
  { key: "closest", label: "Closest" },
  { key: "drifting", label: "Drifting" },
  { key: "owes", label: "Money" },
  { key: "name", label: "A-Z" },
];

export default function PeopleTab({ group }: { group: string }) {
  const push = useNav((s) => s.push);
  const character = useGameStore((s) => s.character);
  const [sort, setSort] = useState<SortKey>("closest");

  if (!character) return null;

  // The school roster (classmates, teachers) is shown here too so a crush or
  // a friend-to-be is one tap away; teachers stay in the School tab.
  const relationships = character.relationships.filter((r) => r.alive && r.type !== "teacher" && !r.hidden);
  const memorial = character.relationships.filter(
    (r) => !r.alive && r.diedAge !== undefined && r.type !== "classmate" && r.type !== "teacher",
  );

  const groupDef = GROUPS.find((g) => g.key === group);
  const lost = group === "lost";
  const open = (id: string) => push("person", { id });
  const base = lost ? lostTouch(character) : groupDef ? relationships.filter((r) => groupDef.types.includes(r.type)) : [];
  const members = sortPeople(base, sort);
  const title = lost ? "Lost touch" : groupDef ? groupDef.title : "In memory";
  const icon = lost ? "heart-dislike" : groupDef ? groupDef.icon : "rose";
  const color = lost ? colors.danger : groupDef ? groupDef.color : colors.textSecondary;

  return (
    <MenuScreen title={title} icon={icon} color={color} scroll={false}>
      <ScrollView contentContainerStyle={tabStyles.scroll} showsVerticalScrollIndicator={false}>
        {(groupDef || lost) && members.length >= 3 && (
          <View style={styles.sortRow}>
            {SORTS.map((o) => (
              <TouchableOpacity key={o.key} accessibilityRole="button" activeOpacity={0.8} onPress={() => setSort(o.key)} style={[styles.sortChip, sort === o.key && { backgroundColor: color + "33", borderColor: color }]}>
                <Text style={[styles.sortText, sort === o.key && { color }]}>{o.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {(groupDef || lost) && members.length === 0 && (
          <Card style={styles.empty}>
            <Ionicons name={icon} size={24} color={color} />
            <Text style={styles.emptyTitle}>{lost ? "Nobody's slipped away. Good." : "No one here right now"}</Text>
          </Card>
        )}
        {(groupDef || lost) &&
          members.map((r, idx) => (
            <FadeInUp key={r.id} delay={Math.min(idx, 8) * 50}>
              <PersonCard c={character} r={r} region={character.originRegion} onOpen={() => open(r.id)} />
            </FadeInUp>
          ))}
        {!groupDef && !lost &&
          memorial.map((r, idx) => (
            <FadeInUp key={r.id} delay={Math.min(idx, 8) * 50}>
              <Card style={styles.person}>
                <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.personRow} onPress={() => open(r.id)}>
                  <View style={[styles.avatarWrap, { borderColor: colors.border, opacity: 0.55 }]}>
                    <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={character.originRegion} age={r.diedAge} size={46} />
                  </View>
                  <View style={styles.personBody}>
                    <Text style={styles.personName} numberOfLines={1}>{r.name}</Text>
                    <Text style={styles.subline}>
                      {(RELATION_META[r.type]?.label ?? r.type)} · died at {r.diedAge}
                      {r.causeOfDeath ? ` · ${r.causeOfDeath}` : ""}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </Card>
            </FadeInUp>
          ))}
      </ScrollView>
    </MenuScreen>
  );
}

function PersonCard({ c, r, region, onOpen }: { c: Character; r: Relationship; region?: RegionKey; onOpen: () => void }) {
  const meta = RELATION_META[r.type] ?? { label: r.type, color: colors.textSecondary };
  const lc = levelColor(r.level);
  const ledger = r.ledger ?? 0;
  const stage = stageOf(c, r);

  return (
    <Card style={styles.person}>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.personRow} onPress={onOpen}>
        <View style={[styles.avatarWrap, { borderColor: meta.color + "88" }]}>
          <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={region} age={ageOf(c, r)} size={46} />
        </View>
        <View style={styles.personBody}>
          <View style={styles.nameRow}>
            <Text style={styles.personName} numberOfLines={1}>
              {r.name}
            </Text>
            {r.favorite ? <Ionicons name="star" size={13} color={colors.gold} /> : null}
            {r.married ? <Chip label="MARRIED" color={colors.love} /> : r.engaged ? <Chip label="ENGAGED" color={colors.love} /> : null}
            {r.type === "child" || r.type === "grandchild" ? (
              <Chip label={r.gender === "male" ? "BOY" : r.gender === "female" ? "GIRL" : "NB"} color={colors.looks} />
            ) : null}
            {r.status === "placed" ? <Chip label="ADOPTED OUT" color={colors.textSecondary} /> : null}
            {ledger !== 0 ? <Chip label={ledger < 0 ? "YOU OWE" : "OWES YOU"} color={ledger < 0 ? colors.danger : colors.primary} /> : null}
          </View>
          <View style={styles.metaRow}>
            <View style={styles.metaLeft}>
              <Chip label={stage.label.toUpperCase()} color={stage.color} />
              <Text style={styles.subline} numberOfLines={1}>
                {jobLine(c, r)}
              </Text>
            </View>
            <Text style={[styles.levelText, { color: lc }]}>{Math.round(r.level)}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.max(3, Math.min(100, r.level))}%`, backgroundColor: lc }]} />
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </TouchableOpacity>
    </Card>
  );
}

const styles = StyleSheet.create({
  sortRow: { flexDirection: "row", gap: 6, marginBottom: spacing.sm },
  sortChip: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 5 },
  sortText: { color: colors.textSecondary, fontFamily: fonts.bold, fontSize: fontSize.xs },
  empty: {
    alignItems: "center",
    gap: 8,
    paddingVertical: spacing.xl,
  },
  emptyTitle: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.base,
  },
  hint: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  hintText: {
    flex: 1,
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.md,
    lineHeight: 19,
  },
  group: {
    marginBottom: spacing.sm,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
  },
  groupTitle: {
    color: colors.textPrimary,
    fontFamily: fonts.extraBold,
    fontSize: fontSize.base,
    letterSpacing: 0.5,
  },
  groupCount: {
    color: colors.textMuted,
    fontFamily: fonts.bold,
    fontSize: fontSize.sm,
  },
  person: {
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatarWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    backgroundColor: colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  personBody: {
    flex: 1,
    gap: 5,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  personName: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontFamily: fonts.bold,
    fontSize: fontSize.base + 1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metaLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  subline: {
    flexShrink: 1,
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.sm,
  },
  levelText: {
    fontFamily: fonts.extraBold,
    fontSize: fontSize.md,
  },
  track: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: radii.pill,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
    paddingVertical: spacing.sm + 2,
  },
  actionText: {
    color: colors.textPrimary,
    fontFamily: fonts.bold,
    fontSize: fontSize.md,
  },
  iconBtn: {
    width: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
  },
});
