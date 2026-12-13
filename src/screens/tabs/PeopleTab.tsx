import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import Card from "../../components/Card";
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
  if (level < 35) return colors.ember;
  if (level < 65) return colors.primary;
  return colors.mint;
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
              <TouchableOpacity key={o.key} accessibilityRole="button" activeOpacity={0.8} onPress={() => setSort(o.key)} style={[styles.sortChip, sort === o.key && styles.sortOn]}>
                <Text style={[styles.sortText, sort === o.key && { color: colors.ink }]}>{o.label}</Text>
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
              <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.prow} onPress={() => open(r.id)}>
                <View style={[styles.avatarWrap, { borderColor: colors.hairline, opacity: 0.55 }]}>
                  <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={character.originRegion} age={r.diedAge} size={50} />
                </View>
                <View style={styles.personBody}>
                  <Text style={styles.personName} numberOfLines={1}>{r.name}</Text>
                  <Text style={styles.subline}>
                    {(r.type === "grandchild" && r.grand?.great ? "Great-grandchild" : (RELATION_META[r.type]?.label ?? r.type))} · died at {r.diedAge}
                    {r.causeOfDeath ? ` · ${r.causeOfDeath}` : ""}
                  </Text>
                </View>
              </TouchableOpacity>
            </FadeInUp>
          ))}
      </ScrollView>
    </MenuScreen>
  );
}

function PersonCard({ c, r, region, onOpen }: { c: Character; r: Relationship; region?: RegionKey; onOpen: () => void }) {
  const lc = levelColor(r.level);
  const ledger = r.ledger ?? 0;
  const stage = stageOf(c, r);
  const tags: string[] = [];
  if (r.married) tags.push("Married");
  else if (r.engaged) tags.push("Engaged");
  if (r.type === "child" || r.type === "grandchild") tags.push(r.gender === "male" ? "Boy" : r.gender === "female" ? "Girl" : "NB");
  if (r.status === "placed") tags.push("Adopted out");
  if (ledger !== 0) tags.push(ledger < 0 ? "You owe" : "Owes you");

  return (
    <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.prow} onPress={onOpen}>
      <View style={[styles.avatarWrap, { borderColor: lc }]}>
        <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={region} age={ageOf(c, r)} size={50} />
      </View>
      <View style={styles.personBody}>
        <View style={styles.nameRow}>
          <Text style={styles.personName} numberOfLines={1}>
            {r.name}
          </Text>
          {r.favorite ? <Ionicons name="star" size={12} color={colors.primary} /> : null}
        </View>
        <Text style={styles.subline} numberOfLines={1}>
          {stage.label} · {jobLine(c, r)}
          {tags.length ? ` · ${tags.join(" · ")}` : ""}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.max(3, Math.min(100, r.level))}%`, backgroundColor: lc, shadowColor: lc }]} />
        </View>
      </View>
      <Text style={styles.levelText}>{Math.round(r.level)}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  sortRow: { flexDirection: "row", gap: 6, marginBottom: spacing.sm },
  sortChip: { borderWidth: 1, borderColor: colors.hairline, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 6 },
  sortOn: { backgroundColor: colors.paper, borderColor: colors.paper },
  prow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  sortText: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.xs },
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
    fontFamily: fonts.semiBold,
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
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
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
    color: colors.textPrimary,
    fontFamily: fonts.light,
    fontSize: 26,
    minWidth: 34,
    textAlign: "right",
  },
  track: {
    height: 1,
    backgroundColor: colors.track,
    marginTop: 4,
  },
  fill: {
    height: 3,
    marginTop: -1,
    borderRadius: 2,
    shadowOpacity: 0.8,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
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
