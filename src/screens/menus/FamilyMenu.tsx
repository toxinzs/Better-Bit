import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import MenuScreen from "../../nav/MenuScreen";
import Card from "../../components/Card";
import { PersonAvatar } from "../../components/Avatar";
import { ageOf } from "../../engine/people";
import { attention, attentionWord, climate, grownOf, kidNotes, minorsOf, parentKind, PARENT_WORD, upkeepOf, kidLine } from "../../engine/kidLife";
import { grandkidsOf, grandNotes, grandLine } from "../../engine/grandkids";
import { colors, fonts, fontSize, spacing } from "../../theme";
import { ms } from "./menuStyles";

export function FamilyMenu() {
  const c = useGameStore((s) => s.character);
  const push = useNav((x) => x.push);
  if (!c) return null;
  const minors = minorsOf(c);
  const grown = grownOf(c);
  const grand = grandkidsOf(c).sort((a, b) => b.level - a.level);
  const at = attention(c);
  const cl = climate(c);
  const kind = PARENT_WORD[parentKind(c)];
  const open = (id: string) => push("person", { id });
  const atCol = at >= 50 ? colors.primary : at >= 30 ? colors.gold : colors.danger;
  const row = (r: (typeof minors)[number]) => {
    const line = kidLine(c, r);
    return (
      <TouchableOpacity key={r.id} accessibilityRole="button" style={styles.row} onPress={() => open(r.id)}>
        <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={c.originRegion} age={ageOf(c, r)} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={styles.value}>{r.name} · {ageOf(c, r)}</Text>
          <Text style={ms.note}>{kidNotes(c, r).join(" · ")}</Text>
          {line ? <Text style={[ms.note, { color: colors.textSecondary }]}>{line}</Text> : null}
        </View>
        <Text style={[styles.level, r.level < 35 ? { color: colors.ember } : null]}>{Math.round(r.level)}</Text>
      </TouchableOpacity>
    );
  };
  const gRow = (r: (typeof grand)[number]) => {
    const line = grandLine(c, r);
    return (
      <TouchableOpacity key={r.id} accessibilityRole="button" style={styles.row} onPress={() => open(r.id)}>
        <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={c.originRegion} age={ageOf(c, r)} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={styles.value}>{r.name} · {ageOf(c, r)}</Text>
          <Text style={ms.note}>{grandNotes(c, r).join(" · ")}</Text>
          {line ? <Text style={[ms.note, { color: colors.textSecondary }]}>{line}</Text> : null}
        </View>
        <Text style={[styles.level, r.level < 35 ? { color: colors.ember } : null]}>{Math.round(r.level)}</Text>
      </TouchableOpacity>
    );
  };
  return (
    <MenuScreen title="Your family" icon="happy" color={colors.love}>
      {minors.length > 0 && (
        <Card>
          <Text style={ms.subheading}>At home</Text>
          <View style={styles.rowBetween}><Text style={styles.label}>Time for them</Text><Text style={[styles.value, { color: atCol }]}>{attentionWord(at)}</Text></View>
          <View style={styles.rowBetween}><Text style={styles.label}>The house feels</Text><Text style={[styles.value, cl.n >= 2 ? { color: colors.danger } : null]}>{cl.n === 0 ? "Settled" : cl.n === 1 ? "A bit tense" : "Hard on them"}</Text></View>
          <View style={styles.rowBetween}><Text style={styles.label}>Cost of raising them</Text><Text style={styles.value}>${upkeepOf(c).toLocaleString()} a year</Text></View>
          <View style={styles.rowBetween}><Text style={styles.label}>How you parent</Text><Text style={styles.value}>{kind.title}</Text></View>
          <Text style={[ms.note, { marginTop: spacing.xs }]}>{kind.line}</Text>
          {cl.n > 0 && <Text style={ms.note}>Right now: {cl.why.join("; ")}.</Text>}
        </Card>
      )}
      {minors.length > 0 && <Card><Text style={ms.subheading}>Kids</Text>{minors.map(row)}</Card>}
      {grown.length > 0 && <Card><Text style={ms.subheading}>Grown</Text>{grown.map(row)}</Card>}
      {grand.length > 0 && <Card><Text style={ms.subheading}>Grandchildren</Text>{grand.map(gRow)}<Text style={[ms.note, { marginTop: spacing.xs }]}>How much of you they get depends on how near they live and how you and their parent are. A day together or a story, from their page, is what builds it.</Text></Card>}
    </MenuScreen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 3 },
  label: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.md },
  value: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md },
  level: { color: colors.textMuted, fontFamily: fonts.bold, fontSize: fontSize.md, minWidth: 28, textAlign: "right" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 6 },
});
