import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { creatorLabel } from "../../engine/creatorCore";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import { MenuRow, SectionLabel } from "../../nav/MenuScreen";
import GradientBg from "../../components/GradientBg";
import Ring from "../../components/Ring";
import { FadeInUp } from "../../motion";
import { getRegion } from "../../data/regions";
import { stageLabel } from "../../data/education";
import { RUNG_NAMES } from "../../data/careers";
import { salaryNow } from "../../engine/career";
import { burnWord, ensureWork, satWord } from "../../engine/workplace";
import { colors, fonts, fontSize, mixColors, radii, spacing } from "../../theme";
import { tabStyles } from "../tabs/sharedStyles";
import type { Character, WorldState } from "../../types";

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const perfColor = (n: number) => (n >= 70 ? colors.primary : n >= 45 ? colors.happiness : colors.danger);
const perfWord = (n: number) => (n >= 85 ? "Outstanding" : n >= 70 ? "Exceeds" : n >= 50 ? "Meets" : n >= 35 ? "Slipping" : "At risk");

// the top of the tab: what you do right now, as a card, whatever that is
function Hero({ c, world, push }: { c: Character; world: WorldState; push: (id: "occupation" | "career" | "findwork" | "school" | "business") => void }) {
  const job = c.job;
  if (c.inJail) {
    return (
      <GradientBg id="workHeroJail" from={mixColors(colors.surface, colors.danger, 0.12)} to={colors.surface} radius={radii.lg} style={styles.hero}>
        <Text style={styles.kicker}>RIGHT NOW</Text>
        <Text style={styles.heroTitle}>Incarcerated</Text>
        <Text style={styles.heroSub}>You can't work from behind bars.</Text>
      </GradientBg>
    );
  }
  if (job) {
    const perf = Math.round(job.perf ?? 55);
    const rapport = Math.round(job.rapport ?? 50);
    const rung = Math.max(0, Math.min(5, job.rung ?? 0));
    const years = Math.max(0, c.age - (job.since ?? c.age));
    return (
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.9} onPress={() => push("career")}>
        <GradientBg id="workHero" from={mixColors(colors.surface, colors.sky, 0.1)} to={colors.surface} radius={radii.lg} style={styles.hero}>
          <View style={styles.rowBetween}>
            <Text style={styles.kicker}>{(job.kind === "parttime" ? "PART-TIME" : job.field ?? "FULL-TIME").toUpperCase()}</Text>
            <Text style={styles.heroTenure}>{years === 0 ? "New role" : `${years} yr in role`}</Text>
          </View>
          <Text style={styles.heroTitle} numberOfLines={1}>{job.title}</Text>
          <Text style={styles.heroSub} numberOfLines={1}>{job.company?.name ?? "Your employer"} · {money(salaryNow(c, world))} a year</Text>

          {(() => {
            const wk = ensureWork(c);
            const sat = job.wp?.sat ?? 55;
            const chips: { t: string; col: string }[] = [];
            if (wk.leave) chips.push({ t: "On leave", col: colors.sky });
            if (wk.burn >= 70) chips.push({ t: burnWord(wk.burn), col: colors.danger });
            else if (wk.burn >= 50) chips.push({ t: burnWord(wk.burn), col: colors.happiness });
            if (sat < 42) chips.push({ t: satWord(sat), col: colors.danger });
            if (job.wp?.rumour) chips.push({ t: "Cuts rumoured", col: colors.danger });
            if (job.wp?.contest) chips.push({ t: "Promotion race", col: colors.happiness });
            return chips.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.sm }}>
                {chips.map((x) => (
                  <View key={x.t} style={{ borderWidth: 1, borderColor: x.col, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
                    <Text style={{ color: x.col, fontFamily: fonts.semiBold, fontSize: fontSize.sm }}>{x.t}</Text>
                  </View>
                ))}
              </View>
            ) : null;
          })()}

          <View style={styles.rungs}>
            {RUNG_NAMES.map((n, i) => (
              <View key={n} style={styles.rung}>
                <View style={[styles.rungDot, i <= rung && { backgroundColor: colors.smarts, borderColor: colors.smarts }, i === rung && styles.rungNow]} />
                {i < RUNG_NAMES.length - 1 ? <View style={[styles.rungLine, i < rung && { backgroundColor: colors.smarts }]} /> : null}
              </View>
            ))}
          </View>
          <View style={styles.rungLabels}>
            <Text style={styles.rungText}>{RUNG_NAMES[0]}</Text>
            <Text style={[styles.rungText, { color: colors.textPrimary, fontFamily: fonts.bold }]}>{RUNG_NAMES[rung]}</Text>
            <Text style={styles.rungText}>{RUNG_NAMES[5]}</Text>
          </View>

          <View style={styles.gauges}>
            <View style={styles.gauge}>
              <Ring size={64} stroke={5} value={perf} color={perfColor(perf)} track={colors.shade}>
                <Text style={styles.gaugeNum}>{perf}</Text>
              </Ring>
              <View>
                <Text style={styles.gaugeLabel}>Performance</Text>
                <Text style={[styles.gaugeWord, { color: perfColor(perf) }]}>{job.pip ? "On a warning" : perfWord(perf)}</Text>
              </View>
            </View>
            <View style={styles.gauge}>
              <Ring size={64} stroke={5} value={rapport} color={perfColor(rapport)} track={colors.shade}>
                <Text style={styles.gaugeNum}>{rapport}</Text>
              </Ring>
              <View>
                <Text style={styles.gaugeLabel}>Boss & team</Text>
                <Text style={[styles.gaugeWord, { color: perfColor(rapport) }]}>{rapport >= 70 ? "Great" : rapport >= 45 ? "Fine" : "Tense"}</Text>
              </View>
            </View>
          </View>
        </GradientBg>
      </TouchableOpacity>
    );
  }
  if (c.retired) {
    return (
      <GradientBg id="workHeroRet" from={mixColors(colors.surface, colors.primary, 0.1)} to={colors.surface} radius={radii.lg} style={styles.hero}>
        <Text style={styles.kicker}>RETIRED</Text>
        <Text style={styles.heroTitle}>Enjoying it</Text>
        <Text style={styles.heroSub}>Your pension and savings are doing the work now.</Text>
      </GradientBg>
    );
  }
  const school = ["elementary", "middle", "high"].includes(c.educationStage) || c.inCollege || !!c.higher;
  if (school) {
    const gpa = c.gpa ?? 3;
    return (
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.9} onPress={() => push("school")}>
        <GradientBg id="workHeroSchool" from={mixColors(colors.surface, colors.happiness, 0.22)} to={colors.surface} radius={radii.lg} style={styles.hero}>
          <Text style={styles.kicker}>IN SCHOOL</Text>
          <Text style={styles.heroTitle}>{stageLabel(c.originRegion, c.educationStage)}</Text>
          <View style={styles.gauges}>
            <View style={styles.gauge}>
              <Ring size={64} stroke={5} value={(gpa / 4) * 100} color={gpa >= 3 ? colors.primary : gpa >= 2 ? colors.happiness : colors.danger} track={colors.shade}>
                <Text style={styles.gaugeNum}>{gpa.toFixed(1)}</Text>
              </Ring>
              <View>
                <Text style={styles.gaugeLabel}>GPA</Text>
                <Text style={styles.gaugeWord}>{gpa >= 3.5 ? "Top of the class" : gpa >= 2.5 ? "Solid" : "Needs work"}</Text>
              </View>
            </View>
          </View>
        </GradientBg>
      </TouchableOpacity>
    );
  }
  const online = creatorLabel(c);
  return (
    <GradientBg id="workHeroNone" from={mixColors(colors.surface, colors.primary, 0.18)} to={colors.surface} radius={radii.lg} style={styles.hero}>
      <Text style={styles.kicker}>{c.unemp ? "BETWEEN JOBS" : online ? "ON YOUR OWN" : "NOT WORKING"}</Text>
      <Text style={styles.heroTitle}>{online ?? (c.unemp ? "Looking for work" : "Nothing yet")}</Text>
      <Text style={styles.heroSub}>{c.unemp ? `Benefits run out in ${c.unemp.yearsLeft} year${c.unemp.yearsLeft === 1 ? "" : "s"}.` : online ? "You make your living online. See Activities → Social media." : "A job, a gig or your own business: start anywhere."}</Text>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.8} style={styles.cta} onPress={() => push("findwork")}>
        <Ionicons name="search" size={16} color={colors.primaryText} />
        <Text style={styles.ctaText}>Find work</Text>
      </TouchableOpacity>
    </GradientBg>
  );
}

export function WorkHub() {
  const character = useGameStore((s) => s.character);
  const world = useGameStore((s) => s.worldState);
  const push = useNav((s) => s.push);
  if (!character) return null;
  const c = character;
  const job = c.inJail
    ? "Incarcerated"
    : [c.job?.title, c.partTime ? `${c.partTime.title} (part-time)` : undefined].filter(Boolean).join(" + ") || creatorLabel(c) || "Unemployed";
  const school = stageLabel(c.originRegion, c.educationStage);
  return (
    <ScrollView contentContainerStyle={tabStyles.scroll} showsVerticalScrollIndicator={false}>
      <FadeInUp>
        <Hero c={c} world={world} push={(id) => push(id)} />
      </FadeInUp>
      {c.business ? (
        <FadeInUp delay={80}>
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.85} style={styles.bizCard} onPress={() => push("business")}>
            <View style={[styles.bizIcon, { backgroundColor: colors.gold + "22" }]}>
              <Ionicons name="storefront" size={20} color={colors.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.bizTitle} numberOfLines={1}>{c.business.name}</Text>
              <Text style={styles.bizSub}>Reputation {Math.round(c.business.rep)} · {c.business.employees} staff</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={[styles.bizProfit, { color: c.business.lastProfit >= 0 ? colors.primary : colors.danger }]}>{c.business.lastProfit >= 0 ? "+" : "-"}{money(Math.abs(c.business.lastProfit))}</Text>
              <Text style={styles.bizSub}>last year</Text>
            </View>
          </TouchableOpacity>
        </FadeInUp>
      ) : null}

      <SectionLabel>Your work</SectionLabel>
      <MenuRow icon="briefcase" color={colors.smarts} title="Occupation" summary={job} delay={0} onPress={() => push("occupation")} />
      <MenuRow
        icon="trending-up" color={colors.primary} title="Career & Promotion"
        summary={c.retired ? "Retired" : c.job?.kind === "fulltime" ? `${Math.round(c.job.perf ?? 55)} performance · ${c.job.title}` : c.unemp ? "Between jobs" : "Ladder, reviews, networking"}
        delay={15} onPress={() => push("career")}
      />
      <MenuRow
        icon="storefront" color={colors.gold} title="Business"
        summary={c.business ? `${c.business.name} · ${c.business.lastProfit >= 0 ? "+" : "-"}$${Math.abs(c.business.lastProfit).toLocaleString()} last year${(c.empire?.holdings ?? []).length ? ` · +${c.empire!.holdings.length} more` : ""}` : "Start your own"}
        delay={22} onPress={() => push("business")}
      />
      <SectionLabel>Getting somewhere</SectionLabel>
      <MenuRow
        icon="search" color={colors.happiness} title="Find Work"
        summary={`${c.age < getRegion(c.originRegion).workAge.parttime ? "Odd jobs" : "Part-time, full-time & gigs"}`}
        delay={30} onPress={() => push("findwork")}
      />
      <MenuRow
        icon="school" color={colors.looks} title="School & Education"
        summary={`${school}${c.gpa != null && c.age >= 5 ? ` · GPA ${c.gpa.toFixed(2)}` : ""}`}
        delay={40} onPress={() => push("school")}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { padding: spacing.lg, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  kicker: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 2.5 },
  heroTenure: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.sm },
  heroTitle: { color: colors.textPrimary, fontFamily: fonts.story, fontSize: fontSize.xxl, marginTop: 2 },
  heroSub: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.md, marginTop: 2 },
  rungs: { flexDirection: "row", alignItems: "center", marginTop: spacing.lg },
  rung: { flexDirection: "row", alignItems: "center", flex: 1 },
  rungDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.shade, borderWidth: 2, borderColor: colors.border },
  rungNow: { width: 16, height: 16, borderRadius: 8, borderColor: colors.textPrimary },
  rungLine: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.shade, marginHorizontal: 2 },
  rungLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  rungText: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs },
  gauges: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  gauge: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md },
  gaugeNum: { color: colors.textPrimary, fontFamily: fonts.semiBold, fontSize: fontSize.lg },
  gaugeLabel: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.sm },
  gaugeWord: { fontFamily: fonts.semiBold, fontSize: fontSize.md, marginTop: 1, color: colors.textPrimary },
  cta: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", backgroundColor: colors.primary, borderRadius: radii.pill, paddingHorizontal: spacing.lg, paddingVertical: 10, marginTop: spacing.md },
  ctaText: { color: colors.primaryText, fontFamily: fonts.semiBold, fontSize: fontSize.base },
  bizCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md + 2, marginBottom: spacing.sm },
  bizIcon: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  bizTitle: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.base + 1 },
  bizSub: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.sm },
  bizProfit: { fontFamily: fonts.semiBold, fontSize: fontSize.lg },
});
