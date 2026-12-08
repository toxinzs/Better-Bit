import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useGameStore } from "../../state/gameStore";
import MenuScreen from "../../nav/MenuScreen";
import Card from "../../components/Card";
import NetWorthChart from "../../components/NetWorthChart";
import Sparkline from "../../components/Sparkline";
import MemoryTimeline, { MEMORY_CATS } from "../../components/MemoryTimeline";
import { memoriesByAge } from "../../engine/memory";
import { totalNetWorth } from "../../engine/lifeEngine";
import { MemoryCat } from "../../types";
import { colors, fonts, fontSize, radii, spacing } from "../../theme";

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString()}`;

// Your life as a timeline: the turning points the game remembers, the ones that came back, and the
// two graphs that show how it all added up.
export function MemoriesMenu() {
  const character = useGameStore((s) => s.character);
  const world = useGameStore((s) => s.worldState);
  const [cat, setCat] = useState<MemoryCat | "All">("All");
  if (!character) return null;
  const all = memoriesByAge(character);
  const shown = (cat === "All" ? all : all.filter((m) => m.cat === cat)).slice().reverse(); // newest first
  const echoes = all.filter((m) => m.echo).length;
  const wealth = (character.wealthHistory ?? []).slice(-60);
  const happy = (character.statHistory ?? []).map((h) => h.happiness);
  const nw = totalNetWorth(character, world);
  const present = MEMORY_CATS.filter((c) => all.some((m) => m.cat === c.key));

  return (
    <MenuScreen title="Memories" icon="time" color={colors.gold}>
      <Card>
        <Text style={styles.heading}>Net worth</Text>
        <Text style={[styles.big, { color: nw >= 0 ? colors.primary : colors.danger }]}>{money(nw)}</Text>
        <NetWorthChart points={wealth} color={nw >= 0 ? colors.primary : colors.danger} />
      </Card>
      {happy.length >= 2 && (
        <Card>
          <Text style={styles.heading}>Happiness over the years</Text>
          <Sparkline values={happy.slice(-60)} color={colors.happiness} />
        </Card>
      )}
      <Card>
        <Text style={styles.heading}>Turning points</Text>
        <Text style={styles.note}>
          {all.length === 0
            ? "Nothing's left a mark yet. The big moments - good and bad - get written down here, and some of them come back later."
            : `${all.length} moment${all.length === 1 ? "" : "s"} remembered${echoes > 0 ? ` · ${echoes} came back to find you` : ""}.`}
        </Text>
        {present.length > 1 && (
          <View style={styles.chips}>
            <Pill label="All" active={cat === "All"} color={colors.primary} onPress={() => setCat("All")} />
            {present.map((c) => (
              <Pill key={c.key} label={c.key} active={cat === c.key} color={c.color} onPress={() => setCat(c.key)} />
            ))}
          </View>
        )}
        <View style={{ marginTop: spacing.md }}>
          <MemoryTimeline character={character} memories={shown} />
        </View>
      </Card>
    </MenuScreen>
  );
}

function Pill({ label, active, color, onPress }: { label: string; active: boolean; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" activeOpacity={0.8} onPress={onPress} style={[styles.pill, { borderColor: color + (active ? "" : "55"), backgroundColor: active ? color + "33" : "transparent" }]}>
      <Text style={[styles.pillText, { color: active ? color : colors.textSecondary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: fonts.bold, fontSize: fontSize.base, color: colors.textPrimary, marginBottom: spacing.xs },
  big: { fontFamily: fonts.bold, fontSize: fontSize.xl, marginBottom: spacing.xs },
  note: { fontFamily: fonts.regular, fontSize: fontSize.sm, color: colors.textSecondary },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.sm },
  pill: { borderWidth: 1, borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: fonts.bold, fontSize: fontSize.xs },
});
