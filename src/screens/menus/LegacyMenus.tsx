import React from "react";
import { Text, View } from "react-native";
import { useGameStore } from "../../state/gameStore";
import MenuScreen from "../../nav/MenuScreen";
import Card from "../../components/Card";
import { colors, spacing } from "../../theme";
import { tabStyles } from "../tabs/sharedStyles";
import { ms } from "./menuStyles";
import { legacyNote, ordinal } from "../../engine/legacy";
import type { Ancestor } from "../../types";

const usd = (n: number) => `$${Math.round(n).toLocaleString()}`;

export function AncestorCard({ a, index }: { a: Ancestor; index: number }) {
  const bits = [
    `Lived to ${a.age}${a.cause ? ` (${a.cause})` : ""}`,
    a.job ? `Last job: ${a.job}` : null,
    a.net > 0 ? `Left ${usd(a.net)}` : "Left no money",
    a.kids > 0 ? `${a.kids} child${a.kids === 1 ? "" : "ren"}` : null,
    a.fame >= 20 ? `Fame ${a.fame}` : null,
  ].filter(Boolean);
  return (
    <Card>
      <View style={ms.statRow}>
        <Text style={ms.statLabel}>{a.name}</Text>
        <Text style={[ms.statValue, { color: colors.gold }]}>{index === 0 ? "Your grandparent" : `${index + 1} generations back`}</Text>
      </View>
      <Text style={tabStyles.logLine}>{bits.join(" · ")}</Text>
      {a.ambitions.length > 0 && <Text style={[tabStyles.logLine, { marginTop: 4 }]}>{`Achieved: ${a.ambitions.join(", ")}`}</Text>}
    </Card>
  );
}

export function FamilyLineMenu() {
  const character = useGameStore((s) => s.character);
  if (!character) return null;
  const l = character.legacy;
  return (
    <MenuScreen title="Family line" icon="git-branch" color={colors.gold}>
      {!l ? (
        <Card><Text style={tabStyles.logLine}>You're the first of your line. What you leave behind decides who comes next.</Text></Card>
      ) : (
        <>
          <Card>
            <View style={ms.statRow}>
              <Text style={ms.statLabel}>{`The ${character.lastName} family`}</Text>
              <Text style={[ms.statValue, { color: colors.gold }]}>{`${ordinal(l.generation)} generation`}</Text>
            </View>
            {legacyNote(character) ? <Text style={tabStyles.logLine}>{legacyNote(character)}</Text> : null}
            {l.inherited > 0 && <Text style={[tabStyles.logLine, { marginTop: 4 }]}>{`Your parent inherited ${usd(l.inherited)} from ${l.ancestors[0].name.split(" ")[0]}.`}</Text>}
            {l.trust > 0 && !l.trustPaid && <Text style={[tabStyles.logLine, { marginTop: 4 }]}>{`A trust of ${usd(l.trust)} pays out when you turn 18.`}</Text>}
            {l.choice && <Text style={[tabStyles.logLine, { marginTop: 4 }]}>{l.choice === "name" ? "You chose to carry the family name." : "You chose to make your own way."}</Text>}
          </Card>
          <View style={{ height: spacing.sm }} />
          {l.ancestors.map((a, i) => <AncestorCard key={i} a={a} index={i} />)}
        </>
      )}
    </MenuScreen>
  );
}
