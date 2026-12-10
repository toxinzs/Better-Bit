import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../state/gameStore";
import Card from "../components/Card";
import { CountUp, Reveal } from "../motion";
import { settings } from "../settings";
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

  // The ending is paced: black, then the name, the years counting up, the scene lit by one candle,
  // the line, the facts, and only then the way forward. Tap anywhere to skip it.
  const [skip, setSkip] = useState(!!settings.reduceMotion);
  const [shownYears, setShownYears] = useState(0);
  const cover = useRef(new Animated.Value(settings.reduceMotion ? 0 : 1)).current;
  const [coverGone, setCoverGone] = useState(!!settings.reduceMotion);
  const finalAge = character?.age ?? 0;
  useEffect(() => {
    if (skip) {
      cover.setValue(0);
      setShownYears(finalAge);
      setCoverGone(true);
      return;
    }
    const a = Animated.timing(cover, { toValue: 0, duration: 1500, delay: 250, useNativeDriver: true });
    a.start(() => setCoverGone(true));
    const t = setTimeout(() => setShownYears(finalAge), 1500);
    return () => {
      a.stop();
      clearTimeout(t);
    };
  }, [skip, finalAge, cover]);

  if (!character) return null;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerWrap}>
          <Reveal at={500} skip={skip}>
            <Text style={styles.kicker}>A LIFE</Text>
          </Reveal>
          <Reveal at={1000} skip={skip} duration={1100}>
            <Text style={styles.name}>
              {character.firstName} {character.lastName}
            </Text>
          </Reveal>
          <Reveal at={1500} skip={skip}>
            <CountUp value={shownYears} prefix="" suffix=" years" duration={skip ? 0 : 1700} style={styles.years} />
          </Reveal>
          <Reveal at={2300} skip={skip} duration={1400} style={styles.sceneWrap}>
            <LifeScene character={character} world={worldState} scrollY={zeroScroll} ending />
          </Reveal>
          <Reveal at={3500} skip={skip} duration={1100}>
            <Text style={styles.line2}>
              {character.causeOfDeath ? `${character.firstName} died of ${character.causeOfDeath.toLowerCase()}.` : `${character.firstName} lived a whole life.`}
            </Text>
          </Reveal>
          <Reveal at={4300} skip={skip} style={styles.facts}>
            <Fact label="NET WORTH" value={`${totalNetWorth(character, worldState) < 0 ? "-" : ""}$${Math.abs(totalNetWorth(character, worldState)).toLocaleString()}`} />
            <Fact label="LIFE SCORE" value={String(lifeScore(character))} />
            <Fact label="LEFT BEHIND" value={String(character.relationships.filter((r) => r.alive).length)} />
          </Reveal>
          <Reveal at={5000} skip={skip} style={{ alignSelf: "stretch", alignItems: "center" }}>
            <Button label="Start another life" variant="primary" size="lg" onPress={() => beginLife(lifeFromSpec(rollLifeSpec()))} style={styles.heroBtn} />
          <Text style={styles.link} onPress={restart} accessibilityRole="button">
            Create a new life instead
          </Text>
          </Reveal>
        </View>

        <Card>
          <Text style={styles.sectionTitle}>Life summary</Text>
          <SummaryRow icon="briefcase" label="Final job" value={character.job ? character.job.title : "Unemployed"} />
          <SummaryRow icon="cash" label="Net worth" value={`${totalNetWorth(character, worldState) < 0 ? "-" : ""}$${Math.abs(totalNetWorth(character, worldState)).toLocaleString()}`} />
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

      </ScrollView>
      {!coverGone ? (
        <Pressable accessibilityLabel="Skip" style={StyleSheet.absoluteFill} onPress={() => setSkip(true)}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#05040c", opacity: cover }]} />
        </Pressable>
      ) : null}
    </SafeAreaView>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: "center", flex: 1 }}>
      <Text style={styles.factValue}>{value}</Text>
      <Text style={styles.factLabel}>{label}</Text>
    </View>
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
  kicker: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 4, marginTop: spacing.lg },
  name: { color: colors.textPrimary, fontFamily: fonts.story, fontSize: 30, textAlign: "center", marginTop: spacing.sm },
  years: { color: colors.textSecondary, fontFamily: fonts.thin, fontSize: 22, letterSpacing: 3, marginTop: 2 },
  sceneWrap: { width: "100%", marginTop: spacing.md },
  line2: { color: colors.textPrimary, fontFamily: fonts.story, fontSize: fontSize.lg, textAlign: "center", marginTop: spacing.sm, paddingHorizontal: spacing.lg },
  facts: { flexDirection: "row", width: "100%", marginTop: spacing.xl, marginBottom: spacing.xl },
  factValue: { color: colors.textPrimary, fontFamily: fonts.light, fontSize: 24 },
  factLabel: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: 10, letterSpacing: 2, marginTop: 4 },
  heroBtn: { alignSelf: "stretch" },
  link: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.base, marginTop: spacing.lg, textDecorationLine: "underline" },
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
