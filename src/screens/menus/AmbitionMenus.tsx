import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import MenuScreen, { SectionLabel } from "../../nav/MenuScreen";
import Card from "../../components/Card";
import Button from "../../components/Button";
import { ambitionDef, suggestions } from "../../engine/ambitions";
import { colors, fonts, fontSize, spacing } from "../../theme";
import { tabStyles } from "../tabs/sharedStyles";
import { ms } from "./menuStyles";

const usd = (n: number) => `$${Math.round(n).toLocaleString()}`;

export function AmbitionMenu() {
  const character = useGameStore((s) => s.character);
  const world = useGameStore((s) => s.worldState);
  const choose = useGameStore((s) => s.chooseAmbition);
  const drop = useGameStore((s) => s.dropAmbition);
  const donate = useGameStore((s) => s.donate);
  if (!character) return null;
  const c = character;
  const active = c.ambition ? ambitionDef(c.ambition.key) : undefined;
  const done = c.ambitionsDone ?? [];
  const pick = suggestions(c, world);
  const amounts = [100, 1000, 10000, 100000].filter((a) => a <= Math.max(100, c.money));
  return (
    <MenuScreen title="Life ambition" icon="flag" color={colors.primary}>
      {c.age < 16 ? (
        <Card><Text style={tabStyles.logLine}>You're too young to plan a life. For now, just live it.</Text></Card>
      ) : active && c.ambition ? (
        <Card>
          <View style={ms.statRow}>
            <Text style={ms.statLabel}>{active.name}</Text>
            <Text style={[ms.statValue, { color: colors.primary }]}>{`${c.ambition.stage}/${active.stages.length}`}</Text>
          </View>
          <Text style={tabStyles.logLine}>{active.blurb}</Text>
          <View style={{ marginTop: spacing.sm, gap: 6 }}>
            {active.stages.map((st, i) => {
              const state = i < c.ambition!.stage ? "done" : i === c.ambition!.stage ? "now" : "later";
              return (
                <View key={i} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
                  <Ionicons name={state === "done" ? "checkmark-circle" : state === "now" ? "radio-button-on" : "ellipse-outline"} size={18} color={state === "done" ? colors.primary : state === "now" ? colors.gold : colors.textMuted} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: state === "later" ? colors.textMuted : colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.base }}>{st.label}</Text>
                    {state === "now" ? <Text style={ms.note}>{st.hint}</Text> : null}
                  </View>
                </View>
              );
            })}
          </View>
          <Button label="Let it go" variant="secondary" icon="close" onPress={drop} style={{ marginTop: spacing.md }} />
        </Card>
      ) : (
        <>
          <Text style={ms.note}>An ambition is a direction for your life, in stages. Each stage is checked against what you actually do, and every one lifts your mood. Pick one that fits where you are.</Text>
          {pick.map((a, i) => (
            <Card key={a.key}>
              <View style={ms.statRow}>
                <Text style={ms.statLabel}>{a.name}{i === 0 ? "  ·  suggested" : ""}</Text>
                <Text style={[ms.statValue, { color: colors.textSecondary }]}>{`${a.stages.length} stages`}</Text>
              </View>
              <Text style={tabStyles.logLine}>{a.blurb}</Text>
              <Text style={ms.note}>{a.stages.map((s) => s.label).join("  >  ")}</Text>
              <Button label={`Pursue ${a.name}`} icon="flag" variant={i === 0 ? "primary" : "secondary"} onPress={() => choose(a.key)} style={{ marginTop: spacing.sm }} />
            </Card>
          ))}
        </>
      )}

      {done.length > 0 ? (
        <>
          <SectionLabel>Completed</SectionLabel>
          <Card>
            {done.map((k, i) => <Text key={i} style={tabStyles.logLine}>{`✓ ${ambitionDef(k)?.name ?? k}`}</Text>)}
          </Card>
        </>
      ) : null}

      {c.age >= 16 ? (
        <>
          <SectionLabel>Give</SectionLabel>
          <Card>
            <Text style={tabStyles.logLine}>{`You've given ${usd(c.givingTotal ?? 0)} in your life. Giving lifts your mood, adds to your standing, and is how a Philanthropist climbs.`}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm }}>
              {amounts.map((a) => <Button key={a} label={usd(a)} variant="secondary" disabled={c.money < a} onPress={() => donate(a)} />)}
            </View>
          </Card>
        </>
      ) : null}
      <View style={{ height: spacing.lg }} />
    </MenuScreen>
  );
}
