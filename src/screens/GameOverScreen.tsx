import React, { useRef } from "react";
import { Animated, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../state/gameStore";
import Card from "../components/Card";
import Button from "../components/Button";
import { colors, fonts, fontSize, spacing } from "../theme";
import { totalNetWorth } from "../engine/lifeEngine";
import LifeScene from "../components/LifeScene";
import { ACHIEVEMENTS, achievementDef } from "../data/achievements";
import { fmt as fmtC } from "../data/social";
import { creatorSummary } from "../engine/creator";
import { lifeScore } from "../engine/achievements";
import { lifeFromSpec, rollLifeSpec } from "../engine/randomLife";
import NetWorthChart from "../components/NetWorthChart";
import MemoryTimeline from "../components/MemoryTimeline";
import { memoriesByAge } from "../engine/memory";
import { heirsOf, ordinal } from "../engine/legacy";

export default function GameOverScreen() {
  const character = useGameStore((s) => s.character);
  const worldState = useGameStore((s) => s.worldState);
  const restart = useGameStore((s) => s.restart);
  const beginLife = useGameStore((s) => s.beginLife);
  const continueLine = useGameStore((s) => s.continueLine);

  const zeroScroll = useRef(new Animated.Value(0)).current;

  if (!character) return null;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerWrap}>
          <View style={{ width: "100%" }}>
            <LifeScene character={character} world={worldState} scrollY={zeroScroll} ending />
          </View>
          <Text style={styles.title}>End of the line</Text>
          <Text style={styles.subtitle}>
            {character.firstName} {character.lastName} lived to {character.age}
            {character.causeOfDeath ? ` (${character.causeOfDeath})` : ""}.
          </Text>
        </View>

        <Card>
          <Text style={styles.sectionTitle}>Life summary</Text>
          <SummaryRow icon="briefcase" label="Final job" value={character.job ? character.job.title : "Unemployed"} />
          <SummaryRow icon="cash" label="Net worth" value={`$${totalNetWorth(character, worldState).toLocaleString()}`} />
          {character.car && <SummaryRow icon="car-sport" label="Car" value={character.car.name} />}
          {character.home && <SummaryRow icon="home" label="Home" value={character.home.name} />}
          <SummaryRow
            icon="school"
            label="Education"
            value={character.hasCollegeDegree ? "College graduate" : character.educationStage}
          />
          <SummaryRow icon="trophy" label="Life score" value={String(lifeScore(character))} />
          {creatorSummary(character) ? <SummaryRow icon="phone-portrait" label="Online" value={`${fmtC(creatorSummary(character)!.peak)} followers at peak · fame ${creatorSummary(character)!.fame}`} /> : null}
          {creatorSummary(character) && creatorSummary(character)!.earned > 0 ? <SummaryRow icon="cash" label="Earned from content" value={`$${Math.round(creatorSummary(character)!.earned).toLocaleString()}`} /> : null}
          <SummaryRow icon="ribbon" label="Achievements" value={`${Object.keys(character.achievements ?? {}).length} of ${ACHIEVEMENTS.length}`} />
          {character.business && <SummaryRow icon="storefront" label="Business" value={character.business.name} />}
          {(character.citizenships ?? []).length > 1 && <SummaryRow icon="id-card" label="Citizenships" value={String((character.citizenships ?? []).length)} />}
          <SummaryRow
            icon="people"
            label="Relationships left behind"
            value={String(character.relationships.filter((r) => r.alive).length)}
          />
        </Card>

        {(character.wealthHistory ?? []).length >= 2 && (
          <Card>
            <Text style={styles.sectionTitle}>How the money went</Text>
            <NetWorthChart points={(character.wealthHistory ?? []).slice(-80)} />
          </Card>
        )}

        {character.estate && character.estate.gross > 0 && (
          <Card>
            <Text style={styles.sectionTitle}>Your estate</Text>
            <Text style={styles.line}>{`$${character.estate.gross.toLocaleString()} left behind${character.estate.tax > 0 ? `, $${character.estate.tax.toLocaleString()} of it taken in estate tax` : ""}.`}</Text>
            {character.estate.lines.map((l, i) => (
              <Text key={i} style={styles.line}>{`${l.name} received $${l.amount.toLocaleString()}.`}</Text>
            ))}
            {character.estate.charity > 0 ? <Text style={styles.line}>{`$${character.estate.charity.toLocaleString()} went to charity.`}</Text> : null}
          </Card>
        )}

        {(character.memories ?? []).length > 0 && (
          <Card>
            <Text style={styles.sectionTitle}>Turning points</Text>
            <MemoryTimeline character={character} memories={memoriesByAge(character)} compact />
          </Card>
        )}

        {Object.keys(character.achievements ?? {}).length > 0 && (
          <Card>
            <Text style={styles.sectionTitle}>What you achieved</Text>
            {Object.entries(character.achievements ?? {}).sort((a, b) => a[1] - b[1]).map(([k, age]) => (
              <Text key={k} style={styles.line}>
                <Text style={styles.lineAge}>[{age}] </Text>
                {achievementDef(k)?.label ?? k}
              </Text>
            ))}
          </Card>
        )}

        <Card>
          <Text style={styles.sectionTitle}>Life story</Text>
          {character.fullLog.map((entry, i) => (
            <Text key={i} style={styles.line}>
              <Text style={styles.lineAge}>[{entry.age}] </Text>
              {entry.text}
            </Text>
          ))}
        </Card>

        {heirsOf(character).length > 0 && (
          <Card>
            <Text style={styles.sectionTitle}>Carry on the family line</Text>
            <Text style={styles.line}>{`Start the ${ordinal((character.legacy?.generation ?? 1) + 1)} generation as a child born to one of your heirs. Their inheritance, temperament and the family you built come with you.`}</Text>
            {heirsOf(character).slice(0, 4).map((h) => (
              <Button
                key={h.rel.id}
                label={`Born to ${h.rel.name.split(" ")[0]}${h.inherited > 0 ? ` (inherited $${h.inherited.toLocaleString()})` : " (no inheritance)"}`}
                icon="git-branch"
                variant="primary"
                onPress={() => continueLine(h.rel.id)}
                style={styles.restartBtn}
              />
            ))}
          </Card>
        )}

        <Button label="Live another random life" icon="dice" variant="primary" size="lg" onPress={() => beginLife(lifeFromSpec(rollLifeSpec()))} style={styles.restartBtn} />
        <Button label="Create a new life" icon="create" variant="secondary" size="lg" onPress={restart} style={styles.restartBtn} />
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <View style={styles.summaryLabelWrap}>
        <Ionicons name={icon} size={15} color={colors.textSecondary} />
        <Text style={styles.summaryLabel}>{label}</Text>
      </View>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  headerWrap: {
    alignItems: "center",
    marginBottom: spacing.xl,
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  title: {
    fontSize: fontSize.xxl,
    fontFamily: fonts.extraBold,
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: fontSize.base,
    fontFamily: fonts.regular,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: spacing.xs,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontFamily: fonts.bold,
    fontSize: fontSize.lg,
    marginBottom: spacing.sm + 2,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xs + 2,
  },
  summaryLabelWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  summaryLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: fontSize.base,
  },
  summaryValue: {
    color: colors.textPrimary,
    fontFamily: fonts.bold,
    fontSize: fontSize.base,
  },
  line: {
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    lineHeight: 20,
    marginBottom: 4,
  },
  lineAge: {
    color: colors.textMuted,
    fontFamily: fonts.semiBold,
  },
  restartBtn: {
    marginTop: spacing.sm,
  },
});
