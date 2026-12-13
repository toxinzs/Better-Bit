import { grandkidsOf } from "../../engine/grandkids";
import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import { MenuRow, SectionLabel } from "../../nav/MenuScreen";
import Card from "../../components/Card";
import Ring from "../../components/Ring";
import { PersonAvatar } from "../../components/Avatar";
import { FadeInUp } from "../../motion";
import { GROUPS } from "../tabs/PeopleTab";
import { ageOf } from "../../engine/people";
import { kidsOf, minorsOf, upkeepOf } from "../../engine/kidLife";
import { circleWord, ensureCircle, lonelyWord, solid } from "../../engine/friends";
import { lostTouch, stageOf, thisYear } from "../../engine/bonds";
import { colors, fonts, fontSize, radii, spacing } from "../../theme";
import { tabStyles } from "../tabs/sharedStyles";
import type { Character, Relationship } from "../../types";

const summarize = (names: string[]) => {
  const first = names.slice(0, 3).map((n) => n.split(" ")[0]);
  return first.join(", ") + (names.length > 3 ? ` +${names.length - 3}` : "");
};

const familySummary = (c: Character): string => { const m = minorsOf(c).length, k = kidsOf(c).length, gk = grandkidsOf(c).length; const gs = gk ? ` · ${gk} grandchild${gk === 1 ? "" : "ren"}` : ""; return m ? `${m} at home · $${upkeepOf(c).toLocaleString()} a year${gs}` : k ? `${k} grown${gs}` : gs.slice(3); };
const circleSummary = (c: Character): string => { const n = solid(c).length; const soc = ensureCircle(c); return `${circleWord(n)} · ${lonelyWord(soc.lonely).toLowerCase()}`; };
const bondColor = (n: number) => (n >= 65 ? colors.mint : n >= 35 ? colors.primary : colors.ember);

function roleWord(r: Relationship): string {
  if (r.type === "partner") return r.married ? "Spouse" : r.engaged ? "Fiancé(e)" : "Partner";
  if (r.type === "mother") return "Mum";
  if (r.type === "father") return "Dad";
  if (r.type === "sibling") return r.gender === "female" ? "Sister" : r.gender === "male" ? "Brother" : "Sibling";
  if (r.type === "child") return "Child";
  if (r.type === "grandchild") return r.grand?.great ? "Great-grandchild" : "Grandchild";
  if (r.type === "friend") return "Friend";
  return r.type[0].toUpperCase() + r.type.slice(1);
}

const groupOf = (r: Relationship) => GROUPS.find((g) => g.types.includes(r.type))?.key ?? "family";

// who deserves a call: people drifting away, and people who aren't well
function needsYou(c: Character, alive: Relationship[]): { r: Relationship; why: string; icon: keyof typeof Ionicons.glyphMap; color: string }[] {
  const out: { r: Relationship; why: string; icon: keyof typeof Ionicons.glyphMap; color: string; sev: number }[] = [];
  for (const r of alive) {
    if (!["partner", "mother", "father", "sibling", "child", "friend", "coworker"].includes(r.type) || r.status === "placed") continue;
    if (r.type === "coworker" && !r.rival) continue;
    const open = (r.mem ?? []).find((m) => !m.used && m.w <= -2);
    if (r.rival) out.push({ r, why: `${r.name.split(" ")[0]} is working against you. ${r.rival.why}`, icon: "flash", color: colors.ember, sev: 90 });
    else if (r.goal && !r.goal.asked && r.level >= 35) out.push({ r, why: `${r.name.split(" ")[0]} is planning to ${r.goal.text}. They might want your help.`, icon: "flag", color: colors.sky, sev: 55 });
    else if (open && r.level >= 25) out.push({ r, why: `${r.name.split(" ")[0]} hasn't forgotten something: ${open.text.charAt(0).toLowerCase()}${open.text.slice(1)}`, icon: "sad", color: colors.primary, sev: 50 + Math.abs(open.w) });
    if ((r.health ?? 100) < 40) out.push({ r, why: `${r.name.split(" ")[0]} isn't well. A visit would mean a lot.`, icon: "medkit", color: colors.ember, sev: 100 - (r.health ?? 100) });
    else if (r.level < 30 && r.status !== "estranged") out.push({ r, why: `${r.name.split(" ")[0]} feels distant. Spend some time together before it's too late.`, icon: "heart-dislike", color: colors.ember, sev: 60 - r.level });
  }
  return out.sort((a, b) => b.sev - a.sev).slice(0, 3);
}

export default function PeopleHub() {
  const character = useGameStore((s) => s.character);
  const push = useNav((s) => s.push);
  if (!character) return null;
  const c = character;
  const alive = c.relationships.filter((r) => r.alive && r.type !== "teacher" && !r.hidden);
  const memorial = c.relationships.filter((r) => !r.alive && r.diedAge !== undefined && r.type !== "classmate" && r.type !== "teacher");
  const teenDatingOpen = c.age >= 13 && c.age < 18 && !alive.some((r) => r.type === "partner");
  const circle = alive
    .filter((r) => ["partner", "mother", "father", "sibling", "child", "grandchild", "friend"].includes(r.type) && r.status !== "placed")
    .sort((a, b) => Number(b.type === "partner") - Number(a.type === "partner") || Number(!!b.favorite) - Number(!!a.favorite) || b.level - a.level)
    .slice(0, 9);
  const upcoming = thisYear(c);
  const lost = lostTouch(c);
  const nudges = needsYou(c, alive);
  const avg = circle.length ? Math.round(circle.reduce((t, r) => t + r.level, 0) / circle.length) : 0;

  return (
    <ScrollView contentContainerStyle={tabStyles.scroll} showsVerticalScrollIndicator={false}>
      {c.pregnancy && (
        <Card style={styles.hint}>
          <Ionicons name="egg" size={20} color={colors.love} />
          <Text style={styles.hintText}>
            {c.pregnancy.carrier === "player"
              ? "You're expecting. The baby arrives next year."
              : c.pregnancy.carrier === "surrogate"
                ? "Your surrogate is expecting. The baby arrives next year."
                : `${c.relationships.find((x) => x.id === c.pregnancy!.carrierId)?.name.split(" ")[0] ?? "Your partner"} is expecting. The baby arrives next year.`}
            {c.pregnancy.plan === "adopt" ? " You've planned an adoption." : ""}
          </Text>
        </Card>
      )}
      {teenDatingOpen && (
        <Card style={styles.hint}>
          <Ionicons name="heart-circle" size={20} color={colors.love} />
          <Text style={styles.hintText}>Dating is open. Tap a classmate or friend your age and choose Ask Out - or wait, someone might ask you.</Text>
        </Card>
      )}

      <FadeInUp>
        <View style={styles.top}>
          <Text style={styles.topNum}>{alive.length}</Text>
          <Text style={styles.topLabel}>{alive.length === 1 ? "PERSON IN YOUR LIFE" : "PEOPLE IN YOUR LIFE"}</Text>
          {circle.length > 0 ? <Text style={styles.topSub}>Your circle averages a bond of {avg}</Text> : null}
        </View>
      </FadeInUp>

      {circle.length > 0 ? (
        <FadeInUp delay={60}>
          <View style={styles.grid}>
            {circle.map((r) => (
              <TouchableOpacity key={r.id} accessibilityRole="button" activeOpacity={0.8} style={styles.person} onPress={() => push("person", { id: r.id })}>
                <Ring size={76} stroke={2.5} value={r.level} color={bondColor(r.level)} track={colors.track}>
                  <View style={styles.avatarClip}>
                    <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={c.originRegion} age={ageOf(c, r)} size={62} />
                  </View>
                </Ring>
                <Text style={styles.personName} numberOfLines={1}>{r.name.split(" ")[0]}</Text>
                <Text style={styles.personRole} numberOfLines={1}>{r.favorite ? "★ " : ""}{roleWord(r)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </FadeInUp>
      ) : null}

      {nudges.length > 0 ? (
        <>
          <SectionLabel>Needs you</SectionLabel>
          {nudges.map((n, i) => (
            <FadeInUp key={n.r.id} delay={80 + i * 60}>
              <TouchableOpacity accessibilityRole="button" activeOpacity={0.8} style={styles.nudge} onPress={() => push("person", { id: n.r.id })}>
                <View style={[styles.nudgeDot, { backgroundColor: n.color }]} />
                <Text style={styles.nudgeText}>{n.why}</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
              </TouchableOpacity>
            </FadeInUp>
          ))}
        </>
      ) : null}

      {upcoming.length > 0 ? (
        <>
          <SectionLabel>This year</SectionLabel>
          <View>
            {upcoming.map((u, i) => (
              <TouchableOpacity key={i} accessibilityRole="button" activeOpacity={0.7} disabled={!u.relId} style={styles.yearRow} onPress={() => u.relId && push("person", { id: u.relId })}>
                <View style={[styles.nudgeDot, { backgroundColor: u.color }]} />
                <Text style={styles.yearText}>{u.text}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      ) : null}

      <SectionLabel>Explore</SectionLabel>
      {c.age >= 14 && <MenuRow icon="people" color={colors.happiness} title="Your circle" summary={circleSummary(c)} delay={0} onPress={() => push("circle")} />}
      {(kidsOf(c).length > 0 || grandkidsOf(c).length > 0) && <MenuRow icon="happy" color={colors.love} title="Your family" summary={familySummary(c)} delay={0} onPress={() => push("family")} />}
      <MenuRow icon="git-network" color={colors.looks} title="Relationship map" summary="Everyone around you, by how close they are" delay={0} onPress={() => push("relmap")} />

      <SectionLabel>Everyone</SectionLabel>
      {GROUPS.map((g, i) => {
        const members = alive.filter((r) => g.types.includes(r.type)).sort((a, b) => b.level - a.level);
        if (members.length === 0 && g.key !== "family") return null;
        return (
          <MenuRow
            key={g.key}
            icon={g.icon}
            color={g.color}
            title={g.title}
            summary={members.length > 0 ? summarize(members.map((m) => m.name)) : "No one yet"}
            badge={String(members.length)}
            right={
              members.length > 0 ? (
                <View style={styles.stack}>
                  {members.slice(0, 3).map((m, k) => (
                    <View key={m.id} style={[styles.stackItem, { marginLeft: k === 0 ? 0 : -10, zIndex: 3 - k }]}>
                      <PersonAvatar name={m.name} id={m.id} type={m.type} gender={m.gender} region={c.originRegion} age={ageOf(c, m)} size={24} />
                    </View>
                  ))}
                </View>
              ) : undefined
            }
            delay={i * 40}
            onPress={() => push("peopleGroup", { group: g.key })}
          />
        );
      })}
      {lost.length > 0 && (
        <MenuRow icon="heart-dislike" color={colors.danger} title="Lost touch" summary={summarize(lost.map((m) => m.name))} badge={String(lost.length)} delay={270} onPress={() => push("peopleGroup", { group: "lost" })} />
      )}
      <MenuRow icon="git-merge" color={colors.looks} title="Family tree" summary="Parents, partner, children and beyond" delay={280} onPress={() => push("tree")} />
      {memorial.length > 0 && (
        <MenuRow icon="rose" color={colors.textSecondary} title="In memory" summary={summarize(memorial.map((m) => m.name))} badge={String(memorial.length)} delay={300} onPress={() => push("peopleGroup", { group: "memory" })} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", paddingTop: spacing.sm, paddingBottom: spacing.lg },
  topNum: { color: colors.textPrimary, fontFamily: fonts.thin, fontSize: 84, lineHeight: 88, letterSpacing: -4 },
  topLabel: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 4, marginTop: 2 },
  topSub: { color: colors.textSecondary, fontFamily: fonts.story, fontSize: fontSize.md, marginTop: spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", marginBottom: spacing.sm },
  person: { width: "33.333%", alignItems: "center", paddingVertical: spacing.md },
  avatarClip: { width: 66, height: 66, borderRadius: 33, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  personName: { color: colors.textPrimary, fontFamily: fonts.semiBold, fontSize: fontSize.base, marginTop: 8, maxWidth: 100 },
  personRole: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", marginTop: 2 },
  nudge: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  nudgeDot: { width: 7, height: 7, borderRadius: 4 },
  nudgeText: { flex: 1, color: colors.textPrimary, fontFamily: fonts.regular, fontSize: fontSize.base, lineHeight: 21 },
  yearRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9 },
  yearText: { flex: 1, color: colors.textPrimary, fontFamily: fonts.regular, fontSize: fontSize.base },
  hint: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  hintText: { flex: 1, color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.md, lineHeight: 19 },
  stack: { flexDirection: "row", alignItems: "center", marginRight: spacing.sm },
  stackItem: { width: 26, height: 26, borderRadius: 13, overflow: "hidden", borderWidth: 2, borderColor: colors.background, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" },
});
