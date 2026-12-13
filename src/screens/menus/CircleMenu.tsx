import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import MenuScreen from "../../nav/MenuScreen";
import Card from "../../components/Card";
import Button from "../../components/Button";
import { PersonAvatar } from "../../components/Avatar";
import { ageOf } from "../../engine/people";
import { circleWord, ensureCircle, freeTime, freeWord, groupsOf, lifeLine, lonelyWord, pals, roleOfFriend, ROLE, solid, ORIGIN, distantPals } from "../../engine/friends";
import { colors, fonts, fontSize, spacing } from "../../theme";
import { ms } from "./menuStyles";

const first = (n: string) => n.split(" ")[0];

export function CircleMenu() {
  const c = useGameStore((s) => s.character);
  const host = useGameStore((x) => x.hostGathering);
  const make = useGameStore((x) => x.makeFriends);
  const push = useNav((x) => x.push);
  if (!c) return null;
  const soc = ensureCircle(c);
  const sol = solid(c);
  const all = pals(c);
  const best = soc.best ? c.relationships.find((r) => r.id === soc.best && r.alive) : undefined;
  const groups = groupsOf(c);
  const free = freeTime(c);
  const away = distantPals(c);
  const adult = c.age >= 18;
  const lonelyCol = soc.lonely >= 3 ? colors.danger : soc.lonely >= 1 ? colors.gold : colors.primary;
  const open = (id: string) => push("person", { id });
  return (
    <MenuScreen title="Your circle" icon="people" color={colors.happiness}>
      <Card>
        <Text style={ms.subheading}>Where you are</Text>
        <View style={styles.rowBetween}><Text style={styles.label}>Close friends</Text><Text style={styles.value}>{sol.length} · {circleWord(sol.length)}</Text></View>
        <View style={styles.rowBetween}><Text style={styles.label}>How it feels</Text><Text style={[styles.value, { color: lonelyCol }]}>{lonelyWord(soc.lonely)}</Text></View>
        <View style={styles.rowBetween}><Text style={styles.label}>Time for people</Text><Text style={[styles.value, free < 35 ? { color: colors.danger } : null]}>{freeWord(free)}</Text></View>
        <Text style={[ms.note, { marginTop: spacing.xs }]}>
          {sol.length >= 3 ? "A circle you can lean on lowers stress and makes the hard years survivable." : sol.length === 0 ? "Nobody close right now. That wears on a person, and it can change." : "A few people. Friendships you don't tend fade; the ones you do don't."}
        </Text>
        {best && (
          <TouchableOpacity accessibilityRole="button" style={styles.best} onPress={() => open(best.id)}>
            <PersonAvatar name={best.name} id={best.id} type={best.type} gender={best.gender} region={c.originRegion} age={ageOf(c, best)} size={38} />
            <View style={{ flex: 1 }}>
              <Text style={styles.bestName}>{best.name}</Text>
              <Text style={ms.note}>Your best friend{soc.bestSince !== undefined ? ` · since you were ${soc.bestSince}` : ""}</Text>
            </View>
          </TouchableOpacity>
        )}
        {adult && (
          <View style={ms.btnRow}>
            <Button label="Have people round" icon="restaurant" size="sm" disabled={sol.length < 2 || soc.host === c.age} onPress={host} />
            <Button label="Go and meet people" icon="walk" size="sm" variant="ghost" disabled={soc.made === c.age} onPress={make} />
          </View>
        )}
        {adult && sol.length < 2 && <Text style={ms.note}>You need at least two close friends to have people round.</Text>}
      </Card>

      {groups.length > 0 && (
        <Card>
          <Text style={ms.subheading}>Your groups</Text>
          {groups.map((g) => {
            const last = soc.met?.[g.key];
            return (
              <View key={g.key} style={{ marginBottom: spacing.sm }}>
                <Text style={styles.value}>{g.name} · {g.members.length}</Text>
                <Text style={ms.note}>{g.members.slice(0, 5).map((m) => first(m.name)).join(", ")}{g.members.length > 5 ? "…" : ""}</Text>
                <Text style={ms.note}>{last === undefined ? "You've never all been in one place." : `Last all together at ${last}.`}</Text>
              </View>
            );
          })}
        </Card>
      )}

      <Card>
        <Text style={ms.subheading}>Friends</Text>
        {all.length === 0 && <Text style={ms.note}>No friends yet.</Text>}
        {[...all].sort((a, b) => b.level - a.level).slice(0, 14).map((r) => (
          <TouchableOpacity key={r.id} accessibilityRole="button" style={styles.row} onPress={() => open(r.id)}>
            <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={c.originRegion} age={ageOf(c, r)} size={34} />
            <View style={{ flex: 1 }}>
              <Text style={styles.value}>{r.name}</Text>
              <Text style={ms.note}>{ROLE[roleOfFriend(r)].word} · {r.pal ? ORIGIN[r.pal.how].word : "Friend"}{r.pal?.life ? ` · ${lifeLine(c, r)}` : ""}</Text>
            </View>
            <Text style={[styles.level, r.level < 35 ? { color: colors.ember } : null]}>{Math.round(r.level)}</Text>
          </TouchableOpacity>
        ))}
        {away.length > 0 && <Text style={[ms.note, { marginTop: spacing.sm }]}>Lost touch with {away.length}: {away.slice(0, 3).map((r) => first(r.name)).join(", ")}. It's not too late to write.</Text>}
      </Card>
    </MenuScreen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 3 },
  label: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.md },
  value: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md },
  level: { color: colors.textMuted, fontFamily: fonts.bold, fontSize: fontSize.md, minWidth: 28, textAlign: "right" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 6 },
  best: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  bestName: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md },
});
